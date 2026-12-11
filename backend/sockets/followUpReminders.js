import FollowUp from "../models/FollowUp.js";

export const startFollowUpReminders = (io) => {

    setInterval(async () => {

        try {

            const now = new Date();

            const followUps = await FollowUp.find({
                status: "Pending",
                reminderDate: {
                    $lte: now
                }
            });

            for (const followUp of followUps) {

                io.to(`user-${followUp.assignedTo}`).emit(
                    "follow-up-reminder",
                    {
                        message: "You have a pending follow-up",
                        followUp
                    }
                );

            }

        } catch (error) {

            console.error(
                "Follow-up reminder error:",
                error.message
            );

        }

    }, 60000);

};