import { Router } from "express";
import {
  activateEmployee,
  createEmployee,
  deactivateEmployee,
  employeeCreateValidation,
  employeeBranchQueryValidation,
  employeeIdValidation,
  employeeUpdateValidation,
  listEmployees,
  updateEmployee
} from "../controllers/employeeController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const managers = ["SUPER_ADMIN", "BRANCH_ADMIN"];
const rosterRoles = [...managers, "TEAM_LEADER"];

router.use(authenticate);
router.get("/", authorizeRoles(...rosterRoles), employeeBranchQueryValidation, authorizeBranch, asyncHandler(listEmployees));
router.post("/", authorizeRoles(...managers), authorizeBranch, employeeCreateValidation, asyncHandler(createEmployee));
router.put("/:employeeId", authorizeRoles(...managers), employeeIdValidation, employeeUpdateValidation, asyncHandler(updateEmployee));
router.patch("/:employeeId/activate", authorizeRoles(...managers), employeeIdValidation, asyncHandler(activateEmployee));
router.delete("/:employeeId", authorizeRoles(...managers), employeeIdValidation, asyncHandler(deactivateEmployee));

export default router;
