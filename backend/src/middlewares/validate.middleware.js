import ApiError from "../utils/ApiError.js";

const validate = (schema) => {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);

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

        req.body = result.data;

        next();
    };
};

export default validate;