import api from "./axios";

export const searchUsers = async (query, signal) => {
    const response = await api.get("/users/search", {
        params: { q: query },
        signal,
    });

    return response.data.data;
};