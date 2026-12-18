import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { registerSchema, loginSchema } from "../validations/auth.validation.js";

import { sendMessageSchema, sendBulkMessagesSchema, historyQuerySchema, syncQuerySchema } from "../validations/message.validation.js";

const validObjectId = "507f1f77bcf86cd799439011";
const anotherObjectId = "507f1f77bcf86cd799439012";
const validUuid = "550e8400-e29b-41d4-a716-446655440000";

describe("Authentication validation", () => {
    it("accepts valid registration data", () => {
        const result = registerSchema.safeParse({
            username: "Test_User",
            email: "TEST@EXAMPLE.COM",
            password: "password123",
        });

        assert.equal(result.success, true);
        assert.equal(result.data.username, "test_user");
        assert.equal(result.data.email, "test@example.com");
    });

    it("rejects usernames shorter than 3 characters", () => {
        const result = registerSchema.safeParse({
            username: "ab",
            email: "test@example.com",
            password: "password123",
        });

        assert.equal(result.success, false);
    });

    it("rejects usernames containing special characters", () => {
        const result = registerSchema.safeParse({
            username: "test-user!",
            email: "test@example.com",
            password: "password123",
        });

        assert.equal(result.success, false);
    });

    it("rejects invalid email addresses", () => {
        const result = loginSchema.safeParse({
            email: "not-an-email",
            password: "password123",
        });

        assert.equal(result.success, false);
    });

    it("rejects passwords shorter than 8 characters", () => {
        const result = loginSchema.safeParse({
            email: "test@example.com",
            password: "short",
        });

        assert.equal(result.success, false);
    });

    it("rejects passwords exceeding 72 UTF-8 bytes", () => {
        const result = loginSchema.safeParse({
            email: "test@example.com",
            password: "a".repeat(73),
        });

        assert.equal(result.success, false);
    });
});

describe("Message validation", () => {
    it("accepts a valid text message", () => {
        const result = sendMessageSchema.safeParse({
            conversationId: validObjectId,
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, true);
    });

    it("rejects an invalid conversation ID", () => {
        const result = sendMessageSchema.safeParse({
            conversationId: "invalid-id",
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects empty message content", () => {
        const result = sendMessageSchema.safeParse({
            conversationId: validObjectId,
            content: "   ",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects message content exceeding 5000 characters", () => {
        const result = sendMessageSchema.safeParse({
            conversationId: validObjectId,
            content: "a".repeat(5001),
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects an invalid client message ID", () => {
        const result = sendMessageSchema.safeParse({
            conversationId: validObjectId,
            content: "Hello",
            clientMessageId: "invalid-uuid",
        });

        assert.equal(result.success, false);
    });
});

describe("Bulk message validation", () => {
    it("accepts valid unique recipients", () => {
        const result = sendBulkMessagesSchema.safeParse({
            recipientIds: [
                validObjectId,
                anotherObjectId,
            ],
            content: "Hello everyone",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, true);
    });

    it("rejects an empty recipient list", () => {
        const result = sendBulkMessagesSchema.safeParse({
            recipientIds: [],
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects more than 50 recipients", () => {
        const recipientIds = Array.from(
            { length: 51 },
            (_, index) =>
                index.toString(16).padStart(24, "0")
        );

        const result = sendBulkMessagesSchema.safeParse({
            recipientIds,
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects duplicate recipient IDs", () => {
        const result = sendBulkMessagesSchema.safeParse({
            recipientIds: [
                validObjectId,
                validObjectId,
            ],
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });

    it("rejects duplicate recipient IDs with different casing", () => {
        const result = sendBulkMessagesSchema.safeParse({
            recipientIds: [
                "507f1f77bcf86cd799439011",
                "507F1F77BCF86CD799439011",
            ],
            content: "Hello",
            clientMessageId: validUuid,
        });

        assert.equal(result.success, false);
    });
});

describe("Conversation history query validation", () => {
    it("uses the default limit when omitted", () => {
        const result = historyQuerySchema.safeParse({});

        assert.equal(result.success, true);
        assert.equal(result.data.limit, 50);
    });

    it("accepts a valid limit and cursor", () => {
        const result = historyQuerySchema.safeParse({
            limit: "25",
            before: validObjectId,
        });

        assert.equal(result.success, true);
        assert.equal(result.data.limit, 25);
    });

    it("rejects a limit greater than 100", () => {
        const result = historyQuerySchema.safeParse({
            limit: "101",
        });

        assert.equal(result.success, false);
    });

    it("rejects an invalid cursor", () => {
        const result = historyQuerySchema.safeParse({
            before: "invalid",
        });

        assert.equal(result.success, false);
    });
});

describe("Pending message sync query validation", () => {
    it("uses the default limit when omitted", () => {
        const result = syncQuerySchema.safeParse({});

        assert.equal(result.success, true);
        assert.equal(result.data.limit, 50);
    });

    it("accepts a valid limit and cursor", () => {
        const result = syncQuerySchema.safeParse({
            limit: "20",
            after: validObjectId,
        });

        assert.equal(result.success, true);
        assert.equal(result.data.limit, 20);
    });

    it("rejects a negative limit", () => {
        const result = syncQuerySchema.safeParse({
            limit: "-1",
        });

        assert.equal(result.success, false);
    });

    it("rejects an invalid sync cursor", () => {
        const result = syncQuerySchema.safeParse({
            after: "invalid",
        });

        assert.equal(result.success, false);
    });
});
