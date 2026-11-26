const cron = require("node-cron");
const Task = require("../models/Task");
const sendEmail = require("../utils/sendEmail");

let running = false;

const checkDueTasks = async () => {
  if (running) return; // avoid overlapping runs
  running = true;

  try {
    const tasks = await Task.find({
      status: "pending",
      reminderSent: false,
      dueDate: { $lte: new Date() },
    })
      .populate("assignedTo", "name email")
      .populate("lead", "name")
      .limit(100);

    for (const task of tasks) {
      // Assigned user was deleted: nobody to notify, don't retry forever
      if (!task.assignedTo?.email) {
        await Task.updateOne({ _id: task._id }, { reminderSent: true });
        continue;
      }

      try {
        await sendEmail({
          to: task.assignedTo.email,
          subject: `Follow-up due: ${task.title}`,
          text:
            `Hi ${task.assignedTo.name},\n\n` +
            `This follow-up is now due.\n\n` +
            `Task: ${task.title}\n` +
            `Lead: ${task.lead?.name || "N/A"}\n` +
            `Due: ${task.dueDate.toLocaleString()}\n` +
            (task.description ? `\nDetails: ${task.description}\n` : ""),
        });
        await Task.updateOne({ _id: task._id }, { reminderSent: true });
      } catch (err) {
        console.error(`Reminder email failed for task ${task._id}:`, err.message);
      }
    }
  } catch (err) {
    console.error("Task reminder job failed:", err.message);
  } finally {
    running = false;
  }
};

const startTaskReminderJob = () => {
  cron.schedule("*/5 * * * *", checkDueTasks); // every 5 minutes
  console.log("Task reminder job started");
};

module.exports = { startTaskReminderJob };