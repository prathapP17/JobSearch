import "server-only";
import type { Connector } from "@/modules/job-discovery/types";
import { ashbyConnector, greenhouseConnector, leverConnector, smartRecruitersConnector } from "./ats";
import { himalayasConnector, remoteOkConnector, weWorkRemotelyConnector } from "./feeds";

/** Every implemented connector. A source counts as automated only if it appears here. */
export const CONNECTORS: Connector[] = [
  greenhouseConnector, leverConnector, ashbyConnector, smartRecruitersConnector,
  remoteOkConnector, himalayasConnector, weWorkRemotelyConnector,
];

export const connectorFor = (sourceKey: string) => CONNECTORS.find((c) => c.sourceKey === sourceKey);
