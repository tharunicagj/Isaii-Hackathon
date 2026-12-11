import { body, validationResult } from "express-validator";
import TelephonyConfig from "../models/TelephonyConfig.js";

export const telephonyConfigValidation = [
  body("provider").isIn(["DEMO", "EXOTEL", "PLIVO"]),
  body("incomingNumber").trim().matches(/^\+?[0-9 ()-]{7,24}$/),
  body("outgoingNumber").trim().matches(/^\+?[0-9 ()-]{7,24}$/)
];

function providerReadiness(provider) {
  if (provider === "EXOTEL") {
    return Boolean(process.env.EXOTEL_API_KEY && process.env.EXOTEL_API_TOKEN && process.env.EXOTEL_SID);
  }
  if (provider === "PLIVO") {
    return Boolean(process.env.PLIVO_AUTH_ID && process.env.PLIVO_AUTH_TOKEN);
  }
  return false;
}

function serializeConfig(config) {
  return {
    provider: config.provider,
    incomingNumber: config.incomingNumber,
    outgoingNumber: config.outgoingNumber,
    isDemo: config.isDemo,
    credentialsConfigured: providerReadiness(config.provider),
    liveCallingAvailable: false,
    updatedAt: config.updatedAt
  };
}

export async function getTelephonyConfig(_req, res) {
  const config = await TelephonyConfig.findById("organization").populate("updatedBy", "name");
  if (!config) {
    return res.json({
      config: {
        provider: "DEMO",
        incomingNumber: "+1-800-555-0100",
        outgoingNumber: "+1-800-555-0101",
        isDemo: true,
        credentialsConfigured: false,
        liveCallingAvailable: false
      }
    });
  }
  res.json({ config: serializeConfig(config) });
}

export async function updateTelephonyConfig(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: "Invalid telephony settings", errors: errors.array() });
  }

  const config = await TelephonyConfig.findByIdAndUpdate(
    "organization",
    {
      $set: {
        provider: req.body.provider,
        incomingNumber: req.body.incomingNumber,
        outgoingNumber: req.body.outgoingNumber,
        isDemo: true,
        updatedBy: req.user._id
      }
    },
    { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.json({
    config: serializeConfig(config),
    message: req.body.provider === "DEMO"
      ? "Central demo telephony settings saved."
      : "Provider settings saved. Live calling is not enabled; calls remain clearly marked as demo until a provider adapter is implemented."
  });
}
