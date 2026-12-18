import mongoose from "mongoose";

import cloudinary from "../config/cloudinary.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { publishMessageCreated } from "../socket/messageEvents.js";

const ATTACHMENT_URL_TTL_SECONDS = 5 * 60;

const uploadToCloudinary = (file, resourceType) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder:
                    process.env.CLOUDINARY_FOLDER ||
                    "cinquechat/attachments",
                resource_type: resourceType,
                type: "authenticated",
                use_filename: false,
                unique_filename: true,
                overwrite: false,
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        uploadStream.end(file.buffer);
    });
};

const deleteCloudinaryAsset = async (publicId, resourceType) => {
    try {
        await cloudinary.uploader.destroy(publicId, {
            resource_type: resourceType,
            type: "authenticated",
        });
    } catch (error) {
        // Cleanup failure should not hide the original error.
        console.error("Cloudinary cleanup failed:", error);
    }
};

// Keep conversation activity consistent when an idempotent
// attachment request returns a message that already exists.
const updateConversationLastMessage = async (conversationId, message) => {
    await Conversation.updateOne(
        {
            _id: conversationId,
            updatedAt: { $lte: message.createdAt },
        },
        {
            $set: {
                lastMessage: message._id,
                updatedAt: message.createdAt,
            },
        }
    );
};

export const uploadConversationAttachment = asyncHandler(
    async (req, res) => {
        const { conversationId } = req.params;
        const { clientMessageId } = req.body;
        const senderId = req.user._id;
        const file = req.file;

        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
            throw new ApiError(400, "Invalid conversation ID.");
        }

        if (
            typeof clientMessageId !== "string" ||
            !clientMessageId.trim() ||
            clientMessageId.length > 100
        ) {
            throw new ApiError(400, "Invalid client message ID.");
        }

        if (!file) {
            throw new ApiError(400, "Please select a file to upload.");
        }

        const conversation = await Conversation.findOne({
            _id: conversationId,
            participants: senderId,
        });

        if (!conversation) {
            throw new ApiError(
                404,
                "Conversation not found or access denied."
            );
        }

        const recipientId = conversation.participants.find(
            (participant) =>
                participant.toString() !== senderId.toString()
        );

        if (!recipientId) {
            throw new ApiError(400, "Invalid conversation participants.");
        }

        const messageFilter = {
            conversationId: conversation._id,
            sender: senderId,
            clientMessageId: clientMessageId.trim(),
        };

        // A normal retry should return the existing message without
        // uploading the same asset again.
        const existingMessage = await Message.findOne(messageFilter);

        if (existingMessage) {
            await updateConversationLastMessage(
                conversation._id,
                existingMessage
            );

            await publishMessageCreated(existingMessage._id);

            return res.status(200).json(
                new ApiResponse(
                    200,
                    existingMessage,
                    "Attachment message already exists."
                )
            );
        }

        const isImage = file.mimetype.startsWith("image/");
        const resourceType = isImage ? "image" : "raw";

        let uploadedAsset;

        try {
            uploadedAsset = await uploadToCloudinary(
                file,
                resourceType
            );
        } catch (error) {
            console.error("Cloudinary upload failed:", error);

            throw new ApiError(
                502,
                "File upload failed. Please try again."
            );
        }

        const attachment = {
            publicId: uploadedAsset.public_id,
            secureUrl: uploadedAsset.secure_url,
            resourceType,
            format:
                uploadedAsset.format ||
                file.originalname.split(".").pop()?.toLowerCase() ||
                "",
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: uploadedAsset.bytes || file.size,
        };

        let message;

        try {
            message = await Message.create({
                conversationId: conversation._id,
                sender: senderId,
                content: "",
                messageType: isImage ? "image" : "file",
                attachments: [attachment],
                clientMessageId: clientMessageId.trim(),
                deliveryStatuses: [
                    {
                        user: recipientId,
                        status: "pending",
                    },
                ],
            });
        } catch (error) {
            // Another identical request may have completed between
            // the initial lookup and this insert.
            if (error.code === 11000) {
                message = await Message.findOne(messageFilter);

                await deleteCloudinaryAsset(
                    uploadedAsset.public_id,
                    resourceType
                );

                if (message) {
                    await updateConversationLastMessage(
                        conversation._id,
                        message
                    );

                    return res.status(200).json(
                        new ApiResponse(
                            200,
                            message,
                            "Attachment message already exists."
                        )
                    );
                }
            } else {
                await deleteCloudinaryAsset(
                    uploadedAsset.public_id,
                    resourceType
                );

                console.error("Attachment message save failed:", error);

                throw new ApiError(
                    500,
                    "Unable to save attachment message."
                );
            }

            if (!message) {
                throw new ApiError(
                    500,
                    "Unable to save attachment message."
                );
            }
        }

        await updateConversationLastMessage(
            conversation._id,
            message
        );

        await publishMessageCreated(message._id);

        return res.status(201).json(
            new ApiResponse(
                201,
                message,
                "Attachment message sent successfully."
            )
        );
    }
);

// Generate a short-lived Cloudinary URL only after confirming
// that the requesting user belongs to the message's conversation.
export const getConversationAttachmentUrl = asyncHandler(
    async (req, res) => {
        const { messageId, attachmentIndex } = req.params;

        if (!mongoose.Types.ObjectId.isValid(messageId)) {
            throw new ApiError(400, "Invalid message ID.");
        }

        // Accept only a non-negative integer path parameter.
        if (!/^(0|[1-9]\d*)$/.test(attachmentIndex)) {
            throw new ApiError(400, "Invalid attachment index.");
        }

        const index = Number(attachmentIndex);

        if (!Number.isSafeInteger(index)) {
            throw new ApiError(400, "Invalid attachment index.");
        }

        const downloadParam = req.query.download;

        if (
            downloadParam !== undefined &&
            downloadParam !== "true" &&
            downloadParam !== "false"
        ) {
            throw new ApiError(
                400,
                "The download parameter must be true or false."
            );
        }

        const message = await Message.findById(messageId)
            .select("conversationId messageType attachments")
            .lean();

        if (!message) {
            throw new ApiError(404, "Message not found.");
        }

        const isParticipant = await Conversation.exists({
            _id: message.conversationId,
            participants: req.user._id,
        });

        if (!isParticipant) {
            // Do not disclose whether an inaccessible message exists.
            throw new ApiError(
                404,
                "Message not found or access denied."
            );
        }

        const attachment = message.attachments?.[index];

        if (!attachment) {
            throw new ApiError(404, "Attachment not found.");
        }

        // This upload implementation stores images and raw files.
        // Reject unsupported resource types rather than guessing.
        if (!["image", "raw"].includes(attachment.resourceType)) {
            throw new ApiError(
                400,
                "This attachment type is not supported."
            );
        }

        const format = attachment.format || attachment.originalName?.split(".").pop()?.toLowerCase();

        if (!attachment.publicId || !format) {
            console.error(
                "Attachment is missing Cloudinary delivery metadata:",
                messageId,
                index
            );

            throw new ApiError(
                500,
                "Attachment delivery information is unavailable."
            );
        }

        const expiresAt =
            Math.floor(Date.now() / 1000) +
            ATTACHMENT_URL_TTL_SECONDS;

        const forceDownload = downloadParam === "true";

        let url;

        try {
            url = cloudinary.utils.private_download_url(
                attachment.publicId,
                format,
                {
                    resource_type: attachment.resourceType,
                    type: "authenticated",
                    expires_at: expiresAt,
                    attachment: forceDownload,
                    target_filename: forceDownload
                        ? attachment.originalName
                        : undefined,
                }
            );
        } catch (error) {
            console.error(
                "Cloudinary signed URL generation failed:",
                error
            );

            throw new ApiError(
                502,
                "Unable to prepare attachment access. Please try again."
            );
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    url,
                    expiresAt,
                    fileName: attachment.originalName || "",
                    mimeType: attachment.mimeType || "",
                    size: attachment.size || 0,
                    download: forceDownload,
                },
                "Attachment access URL generated successfully."
            )
        );
    }
);
