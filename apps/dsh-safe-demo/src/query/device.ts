import { Storage } from "nsh";
import { createDeviceStore } from "./device.store";

const NAMESPACE = "dsh-safe-demo";
const SCHEMA = 2;

/** The composition root: the one place `Storage` is named, and the store is built. */
export const device = createDeviceStore({ storage: Storage, namespace: NAMESPACE, schema: SCHEMA });
