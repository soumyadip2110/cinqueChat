import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

import { logoutUser } from "../api/auth.api";
import { searchUsers } from "../api/user.api";
import { getConversations, createOrGetDirectConversation } from "../api/conversation.api";

import { usePendingMessageSync } from "../features/chat/hooks/usePendingMessageSync";

import { clearAuth } from "../features/auth/authSlice";

import ConversationList from "../features/chat/components/conversation/ConversationList.jsx";
import MessageHistory from "../features/chat/components/chat/MessageHistory.jsx";

const Chat = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const user = useSelector((state) => state.auth.user);

    const {
        messagesByConversation,
        isSyncing,
        syncError,
        syncNow,
        failedDeliveryIds,
        retryFailedDeliveries,
    } = usePendingMessageSync();

    const [error, setError] = useState("");
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    // User search state
    const [query, setQuery] = useState("");
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    // Conversation state
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [isLoadingConversations, setIsLoadingConversations] =
        useState(true);
    const [conversationError, setConversationError] = useState("");
    const [isOpeningConversation, setIsOpeningConversation] =
        useState(false);

    // Fetch the current user's conversations when the page loads.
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

    // Search users with debounce and cancel outdated requests.
    useEffect(() => {
        const trimmedQuery = query.trim();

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

    const handleLogout = async () => {
        setError("");
        setIsLoggingOut(true);

        try {
            await logoutUser();

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Logout failed. Please try again."
            );
        } finally {
            setIsLoggingOut(false);
        }
    };

    const handleSelectUser = (selected) => {
        setSelectedUser(selected);
    };

    const handleOpenConversation = async () => {
        if (!selectedUser) return;

        setConversationError("");
        setIsOpeningConversation(true);

        try {
            const conversation = await createOrGetDirectConversation(
                selectedUser._id
            );

            // Add the conversation to the beginning of the list.
            // Remove an existing copy to avoid duplicates.
            setConversations((currentConversations) => [
                conversation,
                ...currentConversations.filter(
                    (item) => item._id !== conversation._id
                ),
            ]);

            setSelectedConversation(conversation);
        } catch (error) {
            setConversationError(
                error.response?.data?.message ||
                "Unable to open conversation. Please try again."
            );
        } finally {
            setIsOpeningConversation(false);
        }
    };

    const handleSelectConversation = (conversation) => {
        setSelectedConversation(conversation);
        setConversationError("");
    };

    const getOtherParticipant = (conversation) => {
        return conversation?.participants.find(
            (participant) => participant._id !== user?._id
        );
    };

    return (
        <div className="min-h-screen bg-gray-100">
            {/* Header */}
            <header className="flex items-center justify-between border-b bg-white px-6 py-4">
                <h1 className="text-xl font-bold text-gray-900">
                    cinqueChat
                </h1>

                <div className="flex items-center gap-4">
                    <span className="hidden text-sm text-gray-600 sm:block">
                        {user?.username}
                    </span>

                    <button
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-60"
                    >
                        {isLoggingOut ? "Logging out..." : "Logout"}
                    </button>
                </div>
            </header>

            {/* Main content */}
            <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
                {(isSyncing || syncError || failedDeliveryIds.length > 0) && (
                    <section className="rounded-lg bg-white p-4 shadow-sm">
                        {isSyncing && (
                            <p className="text-sm text-gray-500">
                                Synchronizing pending messages...
                            </p>
                        )}

                        {syncError && (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm text-red-600">{syncError}</p>

                                <button
                                    type="button"
                                    onClick={syncNow}
                                    disabled={isSyncing}
                                    className="text-sm font-medium text-blue-600 underline disabled:opacity-50"
                                >
                                    Retry sync
                                </button>
                            </div>
                        )}

                        {failedDeliveryIds.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm text-red-600">
                                    {failedDeliveryIds.length} message delivery acknowledgement(s) failed.
                                </p>

                                <button
                                    type="button"
                                    onClick={retryFailedDeliveries}
                                    className="text-sm font-medium text-blue-600 underline"
                                >
                                    Retry acknowledgements
                                </button>
                            </div>
                        )}
                    </section>
                )}

                {/* Conversations */}
                <section className="rounded-xl bg-white p-6 shadow-sm">
                    <h2 className="text-xl font-semibold text-gray-900">
                        Conversations
                    </h2>

                    <div className="mt-4">
                        <ConversationList
                            conversations={conversations}
                            currentUserId={user?._id}
                            selectedConversationId={selectedConversation?._id}
                            onSelectConversation={handleSelectConversation}
                            isLoading={isLoadingConversations}
                            error={conversationError}
                        />
                    </div>
                </section>

                {/* User search */}
                <section className="rounded-xl bg-white p-6 shadow-sm">
                    <h2 className="text-2xl font-semibold text-gray-900">
                        Welcome, {user?.username}!
                    </h2>

                    <p className="mt-2 text-sm text-gray-500">
                        Search for people to start a conversation.
                    </p>

                    <div className="mt-8">
                        <label
                            htmlFor="user-search"
                            className="mb-2 block text-sm font-medium text-gray-700"
                        >
                            Search users
                        </label>

                        <input
                            id="user-search"
                            type="text"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search by username or email..."
                            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />

                        <p className="mt-2 text-xs text-gray-400">
                            Enter at least 2 characters to search.
                        </p>
                    </div>

                    {/* Search results */}
                    <div className="mt-6">
                        {isSearching && (
                            <p className="py-4 text-center text-sm text-gray-500">
                                Searching users...
                            </p>
                        )}

                        {searchError && (
                            <p className="py-4 text-center text-sm text-red-600">
                                {searchError}
                            </p>
                        )}

                        {!isSearching &&
                            !searchError &&
                            query.trim().length >= 2 &&
                            users.length === 0 && (
                                <p className="py-4 text-center text-sm text-gray-500">
                                    No users found.
                                </p>
                            )}

                        {users.length > 0 && (
                            <div className="divide-y divide-gray-100 rounded-lg border">
                                {users.map((searchedUser) => (
                                    <button
                                        key={searchedUser._id}
                                        type="button"
                                        onClick={() =>
                                            handleSelectUser(searchedUser)
                                        }
                                        className={`flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-gray-50 ${selectedUser?._id === searchedUser._id
                                            ? "bg-blue-50"
                                            : ""
                                            }`}
                                    >
                                        <div>
                                            <p className="font-medium text-gray-900">
                                                {searchedUser.username}
                                            </p>

                                            <p className="mt-1 text-sm text-gray-500">
                                                {searchedUser.email}
                                            </p>
                                        </div>

                                        {selectedUser?._id === searchedUser._id && (
                                            <span className="text-sm font-medium text-blue-600">
                                                Selected
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Selected user */}
                    {selectedUser && (
                        <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
                            <p className="text-sm text-gray-600">
                                Selected user
                            </p>

                            <p className="mt-1 font-semibold text-gray-900">
                                {selectedUser.username}
                            </p>

                            <p className="text-sm text-gray-500">
                                {selectedUser.email}
                            </p>

                            <button
                                type="button"
                                onClick={handleOpenConversation}
                                disabled={isOpeningConversation}
                                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isOpeningConversation
                                    ? "Opening conversation..."
                                    : "Open conversation"}
                            </button>
                        </div>
                    )}

                    {error && (
                        <p className="mt-6 text-sm text-red-600">
                            {error}
                        </p>
                    )}
                </section>

                {/* Selected conversation */}
                {selectedConversation && (
                    <MessageHistory
                        conversationId={selectedConversation._id}
                        currentUserId={user?._id}
                        recipientId={getOtherParticipant(selectedConversation)?._id}
                        syncedMessages={
                            messagesByConversation[
                            String(selectedConversation._id)
                            ] || []
                        }
                    />
                )}

            </main>
        </div>
    );
};

export default Chat;