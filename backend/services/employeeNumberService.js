import Counter from "../models/Counter.js";
import User from "../models/User.js";

async function nextValue(key, existingMaximum) {
  try {
    await Counter.create({ _id: key, value: existingMaximum });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const updated = await Counter.findByIdAndUpdate(
    key,
    { $inc: { value: 1 } },
    { returnDocument: "after" }
  );
  return updated.value;
}

async function maximumEmployeeSequence(branchCode) {
  const escapedCode = branchCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const prefix = `MC-${escapedCode}-`;
  const employees = await User.find({
    employeeId: { $regex: `^${prefix}\\d+$` }
  }).select("employeeId").lean();

  return employees.reduce((maximum, employee) => {
    const sequence = Number(employee.employeeId.slice(prefix.length));
    return Number.isSafeInteger(sequence) ? Math.max(maximum, sequence) : maximum;
  }, 0);
}

async function maximumNumericExtension() {
  const [result] = await User.aggregate([
    { $match: { extension: { $regex: /^\d+$/ } } },
    {
      $set: {
        numericExtension: {
          $convert: { input: "$extension", to: "int", onError: 0, onNull: 0 }
        }
      }
    },
    { $sort: { numericExtension: -1 } },
    { $limit: 1 }
  ]);
  return result?.numericExtension || 1000;
}

export async function generateEmployeeIdentifiers(branch) {
  const [employeeMaximum, extensionMaximum] = await Promise.all([
    maximumEmployeeSequence(branch.code),
    maximumNumericExtension()
  ]);

  const [employeeSequence, extensionSequence] = await Promise.all([
    nextValue(`employee:${branch._id}`, employeeMaximum),
    nextValue("employee-extension", extensionMaximum)
  ]);

  return {
    employeeId: `MC-${branch.code}-${String(employeeSequence).padStart(4, "0")}`,
    extension: String(extensionSequence)
  };
}
