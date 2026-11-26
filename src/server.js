require("dotenv").config();

const required = ["MONGO_URI", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "CLIENT_URL"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}
if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
  console.warn("EMAIL_USER / EMAIL_APP_PASSWORD not set: reminder emails will fail");
}

const app = require("./app");
const connectDB = require("./config/db");
const { startTaskReminderJob } = require("./jobs/taskReminder");

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  startTaskReminderJob();
});