import nodeWindows from "node-windows";

const { Service } = nodeWindows;

const service = new Service({
  name: "JobSearch AI Service",
  script: ""
});

service.on("uninstall", () => {
  console.log("Service removed.");
});

service.uninstall();
