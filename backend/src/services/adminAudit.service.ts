
import type { Request } from "express";
import AdminAuditLog from "../models/AdminAuditLog.js";

type AuditTarget =
  | "user"
  | "post"
  | "report"
  | "admin"
  | "settings"
  | "analytics";

interface AuditInput {
  action: string;
  targetType: AuditTarget;
  targetId?: string;
  details?: Record<string, unknown>;
}

export async function writeAdminAuditLog(
  req: Request,
  input: AuditInput
): Promise<void> {
  if (!req.auth || req.auth.role === "user") {
    throw new Error("An authenticated admin is required for audit logging");
  }

  await AdminAuditLog.create({
    adminId: req.auth.id,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    details: input.details ?? {},
    ipAddress: req.ip,
    userAgent: req.get("user-agent")
  });
}
