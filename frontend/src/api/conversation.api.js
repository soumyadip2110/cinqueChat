import api from "./axios";

export const getConversations = async () => {
    const response = await api.get("/conversations");

    return response.data.data;
};

export const createOrGetDirectConversation = async (participantId) => {
    const response = await api.post("/conversations", {
        participantId,
    });

    return response.data.data;
};
