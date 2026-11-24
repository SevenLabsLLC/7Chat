import { serviceStates, type ServiceStatus } from "@7chat/types";

const status: ServiceStatus = {
  service: "worker",
  state: serviceStates[0],
  detail: "BullMQ workers are not implemented in Milestone 1. No queues are consumed.",
};

console.log(JSON.stringify(status));
