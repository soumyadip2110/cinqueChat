
import ApiError from "../utils/ApiError.js";

const validate = (schema, source = "body") => {
    return (req, res, next) => {
        const result = schema.safeParse(req[source]);

        if (!result.success) {
            return next(
                new ApiError(
                    400,
                    "Invalid request data",
                    result.error.issues.map((issue) => ({
                        field: issue.path.join("."),
                        message: issue.message,
                    }))
                )
            );
        }

        if (source === "body") {
            req.body = result.data;
        } else if (source === "query") {
            req.validatedQuery = result.data;
        }

        next();
    };
};

export default validate;
