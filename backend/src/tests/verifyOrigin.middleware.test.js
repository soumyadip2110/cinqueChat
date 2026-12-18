import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";

import verifyOrigin from "../middlewares/verifyOrigin.middleware.js";

const originalClientUrl = process.env.CLIENT_URL;

afterEach(() => {
    if (originalClientUrl === undefined) {
        delete process.env.CLIENT_URL;
    } else {
        process.env.CLIENT_URL = originalClientUrl;
    }
});

const runMiddleware = (origin) => {
    let receivedError = null;
    let nextCalled = false;

    const req = {
        get: (header) => {
            if (header.toLowerCase() === "origin") {
                return origin;
            }

            return undefined;
        },
    };

    const res = {};

    verifyOrigin(req, res, (error) => {
        if (error) {
            receivedError = error;
        } else {
            nextCalled = true;
        }
    });

    return {
        receivedError,
        nextCalled,
    };
};

describe("verifyOrigin middleware", () => {
    it("allows the configured frontend origin", () => {
        process.env.CLIENT_URL = "https://example.com";

        const result = runMiddleware("https://example.com");

        assert.equal(result.receivedError, null);
        assert.equal(result.nextCalled, true);
    });

    it("rejects a missing origin", () => {
        process.env.CLIENT_URL = "https://example.com";

        const result = runMiddleware(undefined);

        assert.equal(result.nextCalled, false);
        assert.equal(result.receivedError.statusCode, 403);
        assert.equal(
            result.receivedError.message,
            "Request origin is required."
        );
    });

    it("rejects an untrusted origin", () => {
        process.env.CLIENT_URL = "https://example.com";

        const result = runMiddleware("https://attacker.com");

        assert.equal(result.nextCalled, false);
        assert.equal(result.receivedError.statusCode, 403);
    });

    it("rejects an origin with a different port", () => {
        process.env.CLIENT_URL = "https://example.com";

        const result = runMiddleware("https://example.com:8080");

        assert.equal(result.nextCalled, false);
        assert.equal(result.receivedError.statusCode, 403);
    });

    it("rejects an origin with a different protocol", () => {
        process.env.CLIENT_URL = "https://example.com";

        const result = runMiddleware("http://example.com");

        assert.equal(result.nextCalled, false);
        assert.equal(result.receivedError.statusCode, 403);
    });

    it("uses localhost as the default configured origin", () => {
        delete process.env.CLIENT_URL;

        const result = runMiddleware("http://localhost:5173");

        assert.equal(result.receivedError, null);
        assert.equal(result.nextCalled, true);
    });
});
