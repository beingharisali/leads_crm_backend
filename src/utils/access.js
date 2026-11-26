const Lead = require("../models/Lead");
const User = require("../models/User");

const httpError = (status, message) => {
  const err = new Error(message);
  err.statusCode = status;
  return err;
};

// Mongo filter for the leads this user is allowed to see (admins: everything)
const leadAccessFilter = (user) =>
  user.role === "admin"
    ? {}
    : { $or: [{ createdBy: user._id }, { assignedTo: user._id }] };

// Returns the lead if the user can access it, otherwise throws 404
const findAccessibleLead = async (id, user) => {
  if (typeof id !== "string") throw httpError(400, "Invalid lead id");

  const lead = await Lead.findOne({ _id: id, ...leadAccessFilter(user) });
  if (!lead) throw httpError(404, "Lead not found");
  return lead;
};

// Normal users can only assign things to themselves; admins can assign to anyone
const assertCanAssign = async (assignedTo, user) => {
  if (assignedTo === undefined || assignedTo === null || assignedTo === "") return;
  if (typeof assignedTo !== "string") throw httpError(400, "Invalid user id");

  if (user.role !== "admin" && assignedTo !== user.id) {
    throw httpError(403, "You can only assign to yourself");
  }
    if (!(await User.exists({ _id: assignedTo, isApproved: { $ne: false } }))) {
    throw httpError(404, "Assigned user not found or not approved yet");
  }
};

module.exports = { leadAccessFilter, findAccessibleLead, assertCanAssign };