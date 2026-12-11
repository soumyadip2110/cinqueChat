import mongoose from "mongoose";

import cloudinary from "../config/cloudinary.js";
import Conversation from "../models/conversation.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

const uploadToCloudinary = (file, resourceType) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: process.env.CLOUDINARY_FOLDER || "cinquechat/attachments",
                resource_type: resourceType,

                // Authenticated assets require signed delivery.
                type: "authenticated",

                use_filename: false,
                unique_filename: true,
                overwrite: false,
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result);
            }
        );

        uploadStream.end(file.buffer);
    });
};

export const uploadConversationAttachment = asyncHandler(
    async (req, res) => {
        const { conversationId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
            throw new ApiError(400, "Invalid conversation ID.");
        }

        // Confirm that the authenticated user belongs to this conversation.
        const conversation = await Conversation.exists({
            _id: conversationId,
            participants: req.user._id,
        });

        if (!conversation) {
            throw new ApiError(
                404,
                "Conversation not found or access denied."
            );
        }

        const file = req.file;

        if (!file) {
            throw new ApiError(
                400,
                "Please select a file to upload."
            );
        }

        const isImage = file.mimetype.startsWith("image/");
        const resourceType = isImage ? "image" : "raw";

        let uploadedAsset;

        try {
            uploadedAsset = await uploadToCloudinary(file, resourceType);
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

        return res.status(201).json(
            new ApiResponse(
                201,
                attachment,
                "Attachment uploaded successfully."
            )
        );
    }
);
