import { useEffect, useState } from "react";

import { getConversations } from "../../../api/conversation.api.js";

export const useConversations = () => {
    const [conversations, setConversations] = useState([]);
    const [isLoadingConversations, setIsLoadingConversations] = useState(true);
    const [conversationError, setConversationError] = useState("");

    useEffect(() => {
        let isMounted = true;

        const loadConversations = async () => {
            try {
                const results = await getConversations();

                if (isMounted) {
                    setConversations(results);
                }
            } catch (error) {
                if (isMounted) {
                    setConversationError(
                        error.response?.data?.message ||
                        "Unable to load conversations. Please try again."
                    );
                }
            } finally {
                if (isMounted) {
                    setIsLoadingConversations(false);
                }
            }
        };

        loadConversations();

        return () => {
            isMounted = false;
        };
    }, []);

    return {
        conversations,
        setConversations,
        isLoadingConversations,
        conversationError,
        setConversationError,
    };
};