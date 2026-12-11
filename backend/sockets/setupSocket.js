export const setupSocket = (io) => {

    io.on("connection", (socket) => {

        console.log("User connected:", socket.id);

        socket.on("join-user", (userId) => {
            if (typeof userId === "string" && userId.length > 0) {
                socket.join(`user-${userId}`);
            }
        });

        socket.on("join-branch", (branchId) => {
            if (typeof branchId === "string" && branchId.length > 0) {
                socket.join(`branch-${branchId}`);
            }
        });

        socket.on("disconnect", () => {
            console.log("User disconnected:", socket.id);
        });

    });

};