const Task = require("../models/Task");
const { findAccessibleLead, assertCanAssign } = require("../utils/access");

const UPDATE_FIELDS = ["title", "description", "dueDate", "status", "assignedTo"];

const isAdmin = (user) => user.role === "admin";

// A normal user's tasks: assigned to them or created by them
const taskAccessFilter = (user) =>
  isAdmin(user) ? {} : { $or: [{ assignedTo: user._id }, { createdBy: user._id }] };

const canAccess = (task, user) =>
  isAdmin(user) || task.createdBy.equals(user._id) || task.assignedTo.equals(user._id);

const createTask = async (req, res) => {
  const { lead, title, description, dueDate, assignedTo } = req.body;

  const accessibleLead = await findAccessibleLead(lead, req.user);
  await assertCanAssign(assignedTo, req.user);

  const task = await Task.create({
    lead: accessibleLead._id,
    title,
    description,
    dueDate,
    assignedTo: assignedTo || req.user._id,
    createdBy: req.user._id,
  });

  res.status(201).json({ task });
};

const getTasks = async (req, res) => {
  const filter = taskAccessFilter(req.user);

  if (typeof req.query.status === "string" && req.query.status) filter.status = req.query.status;
  if (typeof req.query.lead === "string" && req.query.lead) filter.lead = req.query.lead;
  if (req.query.mine === "true") filter.assignedTo = req.user._id;

  const tasks = await Task.find(filter)
    .populate("lead", "name")
    .populate("assignedTo", "name email")
    .sort({ dueDate: 1 });

  res.json({ tasks });
};

const updateTask = async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task || !canAccess(task, req.user)) {
    res.status(404);
    throw new Error("Task not found");
  }

  await assertCanAssign(req.body.assignedTo, req.user);

  for (const key of UPDATE_FIELDS) {
    if (req.body[key] !== undefined) task.set(key, req.body[key]);
  }

  // If the due date moved, the reminder must fire again
  if (task.isModified("dueDate")) task.reminderSent = false;

  await task.save();
  res.json({ task });
};

const deleteTask = async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task || !canAccess(task, req.user)) {
    res.status(404);
    throw new Error("Task not found");
  }

  await task.deleteOne();
  res.json({ message: "Task deleted" });
};

module.exports = { createTask, getTasks, updateTask, deleteTask };