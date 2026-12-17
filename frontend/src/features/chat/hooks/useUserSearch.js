import { useEffect, useState } from "react";

import { searchUsers } from "../../../api/user.api.js";

export const useUserSearch = () => {
    const [query, setQuery] = useState("");
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    useEffect(() => {
        const trimmedQuery = query.trim();

        // Clear stale results and selection whenever the query changes.
        setUsers([]);
        setSelectedUser(null);
        setSearchError("");

        if (trimmedQuery.length < 2) {
            setIsSearching(false);
            return;
        }

        const controller = new AbortController();

        setIsSearching(true);

        const timeoutId = setTimeout(async () => {
            try {
                const results = await searchUsers(
                    trimmedQuery,
                    controller.signal
                );

                setUsers(results);
            } catch (error) {
                if (!controller.signal.aborted) {
                    setSearchError(
                        error.response?.data?.message ||
                        "Unable to search users. Please try again."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsSearching(false);
                }
            }
        }, 300);

        return () => {
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [query]);

    return {
        query,
        setQuery,
        users,
        selectedUser,
        setSelectedUser,
        isSearching,
        searchError,
    };
};