const Activity = require("../models/Activity");
const { findAccessibleLead } = require("../utils/access");

const MANUAL_TYPES = ["note", "call", "email", "meeting"];

const createActivity = async (req, res) => {
  const { lead, type, content } = req.body;

  if (!MANUAL_TYPES.includes(type)) {
    res.status(400);
    throw new Error(`Type must be one of: ${MANUAL_TYPES.join(", ")}`);
  }

  const accessibleLead = await findAccessibleLead(lead, req.user);

  const activity = await Activity.create({
    lead: accessibleLead._id,
    type,
    content,
    createdBy: req.user._id,
  });

  res.status(201).json({ activity });
};

const getLeadActivities = async (req, res) => {
  const lead = await findAccessibleLead(req.params.leadId, req.user);

  const activities = await Activity.find({ lead: lead._id })
    .populate("createdBy", "name")
    .sort({ createdAt: -1 });

  res.json({ activities });
};

const deleteActivity = async (req, res) => {
  const activity = await Activity.findById(req.params.id);
  if (!activity) {
    res.status(404);
    throw new Error("Activity not found");
  }

  if (activity.type === "status_change") {
    res.status(400);
    throw new Error("Status history entries cannot be deleted");
  }

  const isOwner = activity.createdBy.equals(req.user._id);
  if (!isOwner && req.user.role !== "admin") {
    // Same response as a missing activity, so IDs can't be probed
    res.status(404);
    throw new Error("Activity not found");
  }

  await activity.deleteOne();
  res.json({ message: "Activity deleted" });
};

module.exports = { createActivity, getLeadActivities, deleteActivity };