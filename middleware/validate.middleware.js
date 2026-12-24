
exports.validate = (schema) => {
    return (req, res, next) => {

        const result = schema.safeParse({
            body: req.body
        });

        if (!result.success) {
            return res.status(400).json({
                message: "Validation failed",
                errors: result.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
        }

        // Replace request body with validated data
        req.body = result.data.body;

        next();
    };
};
