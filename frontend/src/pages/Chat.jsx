import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, LogOut, MessageCircle, Plus, RefreshCw, Search, Users, X } from "lucide-react";

import { logoutUser } from "../api/auth.api.js";
import { searchUsers } from "../api/user.api.js";
import { getConversations, createOrGetDirectConversation } from "../api/conversation.api.js";

import { usePendingMessageSync } from "../features/chat/hooks/usePendingMessageSync.js";
import { clearAuth } from "../features/auth/authSlice.js";

import ConversationList from "../features/chat/components/conversation/ConversationList.jsx";
import MessageHistory from "../features/chat/components/chat/MessageHistory.jsx";
import BulkMessageComposer from "../features/chat/components/chat/BulkMessageComposer.jsx";
import { useSocket } from "../features/chat/context/SocketProvider.jsx";

const getInitials = (name = "") => {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("");
};

const getOtherParticipant = (conversation, currentUserId) => {
    return conversation?.participants?.find(
        (participant) =>
            String(participant?._id || participant) !== String(currentUserId)
    );
};

const Chat = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const user = useSelector((state) => state.auth.user);
    const { socket, onlineUserIds } = useSocket();
    const [socketMessagesByConversation, setSocketMessagesByConversation] = useState({});

    const {
        messagesByConversation,
        isSyncing,
        syncError,
        syncNow,
        failedDeliveryIds,
        retryFailedDeliveries,
    } = usePendingMessageSync();

    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState("");

    // User search state
    const [query, setQuery] = useState("");
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    // Conversation state
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [isLoadingConversations, setIsLoadingConversations] = useState(true);
    const [conversationError, setConversationError] = useState("");
    const [actionError, setActionError] = useState("");
    const [isOpeningConversation, setIsOpeningConversation] = useState(false);
    const [isBulkComposerOpen, setIsBulkComposerOpen] = useState(false);


    useEffect(() => {
        if (!socket) return;

        const handleNewMessage = ({ message } = {}) => {
            if (!message?._id) return;

            const conversationId = String(
                message.conversationId?._id ||
                message.conversationId
            );

            if (!conversationId || conversationId === "undefined") return;

            setSocketMessagesByConversation((current) => {
                const existing = current[conversationId] || [];
                const messageIndex = existing.findIndex(
                    (item) => item._id === message._id
                );

                const updated = [...existing];

                if (messageIndex >= 0) {
                    updated[messageIndex] = {
                        ...updated[messageIndex],
                        ...message,
                    };
                } else {
                    updated.push(message);
                }

                return {
                    ...current,
                    [conversationId]: updated,
                };
            });
        };

        const handleMessageStatus = ({
            messageId,
            conversationId,
            deliveryStatuses,
        } = {}) => {
            if (!messageId || !conversationId || !deliveryStatuses) return;

            const key = String(conversationId);

            // Store a partial message update. MessageHistory merges it
            // with the complete message already loaded from REST.
            setSocketMessagesByConversation((current) => {
                const existing = current[key] || [];
                const messageIndex = existing.findIndex(
                    (item) => item._id === messageId
                );

                const updated = [...existing];
                const statusUpdate = {
                    _id: messageId,
                    deliveryStatuses,
                };

                if (messageIndex >= 0) {
                    updated[messageIndex] = {
                        ...updated[messageIndex],
                        ...statusUpdate,
                    };
                } else {
                    updated.push(statusUpdate);
                }

                return {
                    ...current,
                    [key]: updated,
                };
            });
        };

        const handleConversationUpdated = ({ conversation } = {}) => {
            if (!conversation?._id) return;

            setConversations((current) => {
                const updated = [
                    conversation,
                    ...current.filter(
                        (item) => item._id !== conversation._id
                    ),
                ];

                return updated.sort(
                    (a, b) =>
                        new Date(b.updatedAt).getTime() -
                        new Date(a.updatedAt).getTime()
                );
            });

            setSelectedConversation((current) =>
                current?._id === conversation._id
                    ? conversation
                    : current
            );
        };

        socket.on("message:new", handleNewMessage);
        socket.on("message:status", handleMessageStatus);
        socket.on("conversation:updated", handleConversationUpdated);

        return () => {
            socket.off("message:new", handleNewMessage);
            socket.off("message:status", handleMessageStatus);
            socket.off("conversation:updated", handleConversationUpdated);
        };
    }, [socket]);


    // Load conversations when the page mounts.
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
        setLogoutError("");
        setIsLoggingOut(true);

        try {
            await logoutUser();

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (error) {
            setLogoutError(
                error.response?.data?.message ||
                "Logout failed. Please try again."
            );
        } finally {
            setIsLoggingOut(false);
        }
    };

    const handleSelectUser = (searchedUser) => {
        setSelectedUser(searchedUser);
        setActionError("");
    };

    const handleOpenConversation = async () => {
        if (!selectedUser) return;

        setActionError("");
        setIsOpeningConversation(true);

        try {
            const conversation = await createOrGetDirectConversation(
                selectedUser._id
            );

            setConversations((currentConversations) => [
                conversation,
                ...currentConversations.filter(
                    (item) => item._id !== conversation._id
                ),
            ]);

            setSelectedConversation(conversation);
            setSelectedUser(null);
            setQuery("");
        } catch (error) {
            setActionError(
                error.response?.data?.message ||
                "Unable to open conversation. Please try again."
            );
        } finally {
            setIsOpeningConversation(false);
        }
    };

    const handleSelectConversation = (conversation) => {
        setSelectedConversation(conversation);
        setActionError("");
    };

    const handleBackToConversations = () => {
        setSelectedConversation(null);
    };

    const selectedParticipant = getOtherParticipant(
        selectedConversation,
        user?._id
    );

    const isSelectedParticipantOnline = onlineUserIds.has(
        String(selectedParticipant?._id)
    );

    const isSearchingForUsers = query.trim().length >= 2;

    return (
        <div className="flex h-screen min-h-[500px] flex-col overflow-hidden bg-slate-100 text-slate-800">

            {/* Application header */}
            <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                        <MessageCircle size={21} />
                    </div>

                    <div>
                        <h1 className="text-lg font-bold tracking-tight text-slate-900">
                            cinqueChat
                        </h1>
                        <p className="hidden text-xs text-slate-500 sm:block">
                            Stay connected
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                    <div className="hidden text-right sm:block">
                        <p className="text-sm font-semibold text-slate-800">
                            {user?.username}
                        </p>
                        <p className="text-xs text-slate-500">
                            Online
                        </p>
                    </div>

                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
                        {getInitials(user?.username)}
                    </div>

                    <button
                        type="button"
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        title="Logout"
                        aria-label="Logout"
                        className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <LogOut size={16} />
                        <span className="hidden sm:inline">
                            {isLoggingOut ? "Logging out..." : "Logout"}
                        </span>
                    </button>
                </div>
            </header>

            {/* Main application area */}
            <main className="flex min-h-0 flex-1 p-0 sm:p-3 lg:p-4">
                <div className="mx-auto flex min-h-0 w-full max-w-[1600px] overflow-hidden bg-white sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-sm">

                    {/* Sidebar */}
                    <aside
                        className={`${selectedConversation ? "hidden md:flex" : "flex"
                            } w-full shrink-0 flex-col border-r border-slate-200 md:w-[320px] lg:w-[360px] xl:w-[390px]`}
                    >
                        {/* Sidebar heading */}
                        <div className="flex shrink-0 items-center justify-between px-5 pb-4 pt-5">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">
                                    Messages
                                </h2>
                                <p className="mt-1 text-sm text-slate-500">
                                    Your conversations
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsBulkComposerOpen(true)}
                                title="Send a message to multiple people"
                                className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                                <Users size={17} />
                                <span className="hidden sm:inline">Bulk message</span>
                            </button>
                        </div>

                        {/* Search input */}
                        <div className="shrink-0 px-4 pb-4">
                            <div className="relative">
                                <Search
                                    size={18}
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />

                                <input
                                    type="text"
                                    value={query}
                                    onChange={(event) =>
                                        setQuery(event.target.value)
                                    }
                                    placeholder="Search people..."
                                    aria-label="Search people"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
                                />

                                {query && (
                                    <button
                                        type="button"
                                        onClick={() => setQuery("")}
                                        aria-label="Clear search"
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
                                    >
                                        <X size={17} />
                                    </button>
                                )}
                            </div>

                            {isSearchingForUsers && (
                                <p className="mt-2 text-xs text-slate-400">
                                    Search results
                                </p>
                            )}
                        </div>

                        {/* Sidebar content */}
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {isSearchingForUsers ? (
                                <div className="px-3 pb-4">
                                    {isSearching && (
                                        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                                            <RefreshCw
                                                size={16}
                                                className="animate-spin"
                                            />
                                            Searching...
                                        </div>
                                    )}

                                    {searchError && (
                                        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
                                            {searchError}
                                        </p>
                                    )}

                                    {!isSearching &&
                                        !searchError &&
                                        users.length === 0 && (
                                            <div className="px-4 py-10 text-center">
                                                <Search
                                                    size={25}
                                                    className="mx-auto text-slate-300"
                                                />
                                                <p className="mt-3 text-sm font-medium text-slate-700">
                                                    No users found
                                                </p>
                                                <p className="mt-1 text-xs text-slate-400">
                                                    Try another username or email.
                                                </p>
                                            </div>
                                        )}

                                    {users.map((searchedUser) => {
                                        const isSelected =
                                            selectedUser?._id === searchedUser._id;

                                        return (
                                            <button
                                                key={searchedUser._id}
                                                type="button"
                                                onClick={() =>
                                                    handleSelectUser(searchedUser)
                                                }
                                                className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${isSelected
                                                    ? "bg-blue-50 ring-1 ring-blue-100"
                                                    : "hover:bg-slate-50"
                                                    }`}
                                            >
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 font-semibold text-slate-600">
                                                    {getInitials(searchedUser.username)}
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-semibold text-slate-800">
                                                        {searchedUser.username}
                                                    </p>
                                                    <p className="mt-1 truncate text-xs text-slate-500">
                                                        {searchedUser.email}
                                                    </p>
                                                </div>

                                                {isSelected && (
                                                    <span className="text-xs font-semibold text-blue-600">
                                                        Selected
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}

                                    {selectedUser && (
                                        <div className="sticky bottom-0 mt-3 border-t border-slate-100 bg-white p-3">
                                            <button
                                                type="button"
                                                onClick={handleOpenConversation}
                                                disabled={isOpeningConversation}
                                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                {isOpeningConversation ? (
                                                    <>
                                                        <RefreshCw
                                                            size={16}
                                                            className="animate-spin"
                                                        />
                                                        Opening conversation...
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus size={17} />
                                                        Start conversation
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="px-3 pb-4">
                                    <div className="mb-2 flex items-center justify-between px-2">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                            Recent conversations
                                        </h3>
                                        <span className="text-xs text-slate-400">
                                            {conversations.length}
                                        </span>
                                    </div>

                                    <ConversationList
                                        conversations={conversations}
                                        currentUserId={user?._id}
                                        selectedConversationId={selectedConversation?._id}
                                        onSelectConversation={handleSelectConversation}
                                        isLoading={isLoadingConversations}
                                        error={conversationError}
                                        onlineUserIds={onlineUserIds}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Sidebar footer */}
                        <div className="shrink-0 border-t border-slate-100 px-5 py-3">
                            <p className="text-center text-xs text-slate-400">
                                cinqueChat
                            </p>
                        </div>
                    </aside>

                    {/* Chat panel */}
                    <section
                        className={`${selectedConversation ? "flex" : "hidden md:flex"
                            } min-w-0 flex-1 flex-col bg-slate-50`}
                    >
                        {selectedConversation ? (
                            <>
                                {/* Conversation header */}
                                <div className="flex h-[72px] shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
                                    <button
                                        type="button"
                                        onClick={handleBackToConversations}
                                        aria-label="Back to conversations"
                                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 md:hidden"
                                    >
                                        <ArrowLeft size={20} />
                                    </button>

                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700">
                                        {getInitials(
                                            selectedParticipant?.username
                                        )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <h2 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                                            {selectedParticipant?.username ||
                                                "Conversation"}
                                        </h2>
                                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                            <span
                                                className={`h-2 w-2 rounded-full ${isSelectedParticipantOnline
                                                    ? "bg-emerald-500"
                                                    : "bg-slate-300"
                                                    }`}
                                            />
                                            {isSelectedParticipantOnline ? "Online" : "Offline"}
                                        </p>
                                    </div>
                                </div>

                                {/* Sync and action status */}
                                {(isSyncing ||
                                    syncError ||
                                    failedDeliveryIds.length > 0 ||
                                    actionError ||
                                    logoutError) && (
                                        <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
                                            {isSyncing && (
                                                <p className="flex items-center gap-2 text-xs text-slate-500">
                                                    <RefreshCw
                                                        size={14}
                                                        className="animate-spin"
                                                    />
                                                    Synchronizing pending messages...
                                                </p>
                                            )}

                                            {syncError && (
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <p className="text-xs text-red-600">
                                                        {syncError}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={syncNow}
                                                        disabled={isSyncing}
                                                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                                                    >
                                                        Retry sync
                                                    </button>
                                                </div>
                                            )}

                                            {failedDeliveryIds.length > 0 && (
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <p className="text-xs text-red-600">
                                                        {failedDeliveryIds.length} delivery acknowledgement(s) failed.
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={retryFailedDeliveries}
                                                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                                                    >
                                                        Retry acknowledgements
                                                    </button>
                                                </div>
                                            )}

                                            {actionError && (
                                                <p className="text-xs text-red-600">
                                                    {actionError}
                                                </p>
                                            )}

                                            {logoutError && (
                                                <p className="text-xs text-red-600">
                                                    {logoutError}
                                                </p>
                                            )}
                                        </div>
                                    )}

                                {/* Message history and composer */}
                                <div className="flex min-h-0 flex-1 flex-col">
                                    <MessageHistory
                                        key={selectedConversation._id}
                                        conversationId={selectedConversation._id}
                                        currentUserId={user?._id}
                                        recipientId={selectedParticipant?._id}
                                        syncedMessages={[
                                            ...(messagesByConversation[
                                                String(selectedConversation._id)
                                            ] || []),

                                            ...(socketMessagesByConversation[
                                                String(selectedConversation._id)
                                            ] || []),
                                        ]}
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                                <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-50 text-blue-500">
                                    <MessageCircle size={36} strokeWidth={1.6} />
                                </div>

                                <h2 className="mt-6 text-xl font-semibold text-slate-800">
                                    Welcome to cinqueChat
                                </h2>

                                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                                    Select a conversation to start messaging,
                                    or search for someone to begin a new
                                    conversation.
                                </p>

                                <div className="mt-6 hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs text-slate-400 md:flex">
                                    <MessageCircle size={14} />
                                    Your conversations appear here
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>
            {isBulkComposerOpen && (
                <BulkMessageComposer
                    currentUserId={user?._id}
                    onClose={() => setIsBulkComposerOpen(false)}
                />
            )}
        </div>
    );
};

export default Chat;
