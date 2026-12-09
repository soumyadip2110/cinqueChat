
import User from "../models/user.model.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

export const searchUsers = asyncHandler(async (req, res) => {
    const { q } = req.validatedQuery;

    // Escape special regex characters from user input.
    const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const users = await User.find({
        _id: { $ne: req.user._id },
        $or: [
            { username: { $regex: escapedQuery, $options: "i" } },
            { email: { $regex: escapedQuery, $options: "i" } },
        ],
    })
        .select("_id username email")
        .limit(10)
        .sort({ username: 1 });

    return res.status(200).json(
        new ApiResponse(
            200,
            users,
            "Users fetched successfully"
        )
    );
});
