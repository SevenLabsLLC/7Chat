import { serviceStates, type ServiceStatus } from "@7chat/types";

const status: ServiceStatus = {
  service: "gateway",
  state: serviceStates[0],
  detail: "Socket.IO realtime gateway is not implemented in Milestone 1.",
};

console.log(JSON.stringify(status));
