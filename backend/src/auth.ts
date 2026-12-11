import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { Staff, StaffRole, User } from "@bit/shared/types";
import type { Collections, StaffDoc } from "./db";
import { forbidden, HttpError } from "./http";

/** Same role groups as the admin sidebar (apps/admin/src/nav.ts). */
export const ROLES = {
  ALL: ["super_admin", "manager", "dept_staff", "delivery"],
  OPS: ["super_admin", "manager", "dept_staff"],
  MGMT: ["super_admin", "manager"],
  SUPER: ["super_admin"],
} satisfies Record<string, StaffRole[]>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { staff?: Staff; student?: User } }
}

/** Staff (admins included) stay signed in for 2 days. */
export const signStaffToken = (staffId: string, secret: string) =>
  jwt.sign({ sub: staffId, kind: "staff" }, secret, { expiresIn: "2d" });

/** Students stay signed in on their phone for 15 days. */
export const signStudentToken = (userId: string, secret: string) =>
  jwt.sign({ sub: userId, kind: "student" }, secret, { expiresIn: "15d" });

/** The staff fields the API sends out: no password hash or lockout counters. */
export function toStaff(doc: StaffDoc): Staff {
  const { _id, passwordHash, loginFails: _f, lockedUntil: _l, passwordChangedAt: _p, ...rest } = doc;
  return { id: _id, ...rest, hasPassword: !!passwordHash };
}

/**
 * Reads the bearer token and loads the staff member or student fresh from the db on every
 * request, so disabling an account or changing a role takes effect immediately.
 * Sets req.staff or req.student; leaves both unset when there is no token.
 */
export function loadAuth(c: Collections, secret: string) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return next();
    let payload: { sub: string; kind: string; iat?: number };
    try {
      payload = jwt.verify(header.slice(7), secret) as typeof payload;
    } catch {
      return next(new HttpError(401, "Your session has expired, please log in again"));
    }
    if (payload.kind === "staff") {
      const doc = await c.staff.findOne({ _id: payload.sub });
      if (!doc || !doc.isActive) return next(new HttpError(401, "Your account is not active"));
      // A password change logs out every session that started before it.
      if (doc.passwordChangedAt && (payload.iat ?? 0) < Math.floor(doc.passwordChangedAt.getTime() / 1000)) {
        return next(new HttpError(401, "Your password was changed, please log in again"));
      }
      req.staff = toStaff(doc);
    } else if (payload.kind === "student") {
      const doc = await c.users.findOne({ _id: payload.sub });
      if (!doc) return next(new HttpError(401, "Please log in again"));
      const { _id, ...rest } = doc;
      req.student = { id: _id, ...rest };
    } else {
      return next(new HttpError(401, "Please log in again"));
    }
    next();
  };
}

/** Route guard: a logged-in student. */
export const requireStudent = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.student) return next(new HttpError(401, req.staff ? "This is for students only" : "Please log in"));
  next();
};

/** Route guard: logged-in staff with one of the given roles. */
export const requireRole = (roles: readonly StaffRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.staff) return next(new HttpError(401, "Please log in"));
    if (!roles.includes(req.staff.role)) return next(forbidden());
    next();
  };

/** Department staff only see their own departments; everyone else sees all. */
export const deptScope = (s: Staff): string[] | null => (s.role === "dept_staff" ? s.departmentIds : null);

export function assertDeptAccess(s: Staff, departmentId: string) {
  const scope = deptScope(s);
  if (scope && !scope.includes(departmentId)) throw forbidden("This belongs to a department you don't manage");
}
