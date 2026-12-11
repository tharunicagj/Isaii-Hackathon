import { Router } from "express";
import {
  createTeam,
  deleteTeam,
  listTeams,
  setTeamMembers,
  teamValidation,
  teamBranchQueryValidation,
  teamIdValidation,
  updateTeam
} from "../controllers/teamController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const managers = ["SUPER_ADMIN", "BRANCH_ADMIN"];

router.use(authenticate);
router.get("/", authorizeRoles(...managers, "TEAM_LEADER"), teamBranchQueryValidation, authorizeBranch, asyncHandler(listTeams));
router.post("/", authorizeRoles(...managers), authorizeBranch, teamValidation, asyncHandler(createTeam));
router.put("/:teamId", authorizeRoles(...managers), teamIdValidation, teamValidation, asyncHandler(updateTeam));
router.put("/:teamId/members", authorizeRoles(...managers), teamIdValidation, asyncHandler(setTeamMembers));
router.delete("/:teamId", authorizeRoles(...managers), teamIdValidation, asyncHandler(deleteTeam));

export default router;
