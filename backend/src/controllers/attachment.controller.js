import mongoose from "mongoose";

import cloudinary from "../config/cloudinary.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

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

        // Check idempotency before uploading. A normal retry should
        // return the already-created message without uploading again.
        const messageFilter = {
            conversationId: conversation._id,
            sender: senderId,
            clientMessageId: clientMessageId.trim(),
        };

        const existingMessage = await Message.findOne(messageFilter);

        if (existingMessage) {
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
            format: uploadedAsset.format || "",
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
            }

            if (error.code !== 11000) {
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

        await Conversation.updateOne(
            {
                _id: conversation._id,
                updatedAt: { $lte: message.createdAt },
            },
            {
                $set: {
                    lastMessage: message._id,
                    updatedAt: message.createdAt,
                },
            }
        );

        return res.status(201).json(
            new ApiResponse(
                201,
                message,
                "Attachment message sent successfully."
            )
        );
    }
);
