import api from "./axios";

// Send a message to one conversation.
export const sendMessage = async ({ conversationId, content, clientMessageId }) => {
    const response = await api.post("/messages", {
        conversationId,
        content,
        clientMessageId,
    });

    return response.data.data;
};

// Upload an attachment and create its message.
export const uploadConversationAttachment = async ({
    conversationId,
    file,
    clientMessageId,
    onUploadProgress,
}) => {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("clientMessageId", clientMessageId);

    const response = await api.post(
        `/messages/${conversationId}/attachments`,
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
            // axios onUploadProgress
            onUploadProgress: (event) => {
                if (!event.total || !onUploadProgress) return;
                
                const progress = Math.round(
                    (event.loaded * 100) / event.total
                );
                
                // user-defined onUploadProgress
                onUploadProgress(progress);
            },
        }
    );

    return response.data.data;
};

// Request a short-lived, authorized Cloudinary delivery URL.
export const getConversationAttachmentUrl = async ({
    messageId,
    attachmentIndex,
    download = false,
}) => {
    const response = await api.get(
        `/messages/${messageId}/attachments/${attachmentIndex}`,
        {
            params: {
                download: String(download),
            },
        }
    );

    return response.data.data;
};

// Send the same message to multiple recipients.
export const sendBulkMessages = async ({
    recipientIds,
    content,
    clientMessageId,
}) => {
    const response = await api.post("/messages/bulk", {
        recipientIds,
        content,
        clientMessageId,
    });

    return response.data.data;
};

// Fetch conversation history.
export const getConversationMessages = async (
    conversationId,
    { limit = 50, before } = {}
) => {
    const response = await api.get(`/messages/${conversationId}`, {
        params: {
            limit,
            ...(before && { before }),
        },
    });

    return response.data.data;
};

// Fetch pending messages for the logged-in user.
export const syncPendingMessages = async ({
    limit = 50,
    after,
} = {}) => {
    const response = await api.get("/messages/sync", {
        params: {
            limit,
            ...(after && { after }),
        },
    });

    return response.data.data;
};

// Acknowledge message delivery.
export const markMessageDelivered = async (messageId) => {
    const response = await api.patch(
        `/messages/${messageId}/delivered`
    );

    return response.data.data;
};

// Acknowledge that a message has been read.
export const markMessageRead = async (messageId) => {
    const response = await api.patch(
        `/messages/${messageId}/read`
    );

    return response.data.data;
};
