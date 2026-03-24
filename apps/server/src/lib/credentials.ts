import keytar from "keytar";

import { config } from "../config.js";

export async function saveSecret(secretRef: string, username: string, password: string) {
  await keytar.setPassword(config.serviceName, `${secretRef}:${username}`, password);
}

export async function getSecret(secretRef: string, username: string) {
  return keytar.getPassword(config.serviceName, `${secretRef}:${username}`);
}

export async function deleteSecret(secretRef: string, username: string) {
  await keytar.deletePassword(config.serviceName, `${secretRef}:${username}`);
}

