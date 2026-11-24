import { serviceStates, type ServiceStatus } from "@7chat/types";

const status: ServiceStatus = {
  service: "gateway",
  state: serviceStates[0],
  detail:
    "Socket.IO runs in the API process for Milestone 2. This package stays a scale-out seam and does not open a second socket server.",
};

console.log(JSON.stringify(status));
