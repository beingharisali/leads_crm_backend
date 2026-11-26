const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || "Server error";

  if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(", ");
  } else if (err.name === "CastError") {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    message = "Duplicate value";
  } else if (err.name === "MulterError") {
    status = 400;
  }

  if (status < 400) status = 500;

  // Don't leak internal error details in production
  if (status === 500 && process.env.NODE_ENV === "production") {
    message = "Server error";
  }

  if (status === 500) console.error(err);

  res.status(status).json({
    message,
    ...(process.env.NODE_ENV === "development" && status === 500 && { stack: err.stack }),
  });
};

module.exports = errorHandler;