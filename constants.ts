
export const DEFAULT_TOPIC = "/waku/2/default-waku/proto";
export const SIGNAL_TOPIC = "/getwakud/1/signal/proto";

export const TIME_RANGES = [
    { label: '1h', ms: 3600 * 1000 },
    { label: '4h', ms: 4 * 3600 * 1000 },
    { label: '12h', ms: 12 * 3600 * 1000 },
    { label: '24h', ms: 24 * 3600 * 1000 },
    { label: '7d', ms: 7 * 24 * 3600 * 1000 },
    { label: '30d', ms: 30 * 24 * 3600 * 1000 },
    { label: '6m', ms: 180 * 24 * 3600 * 1000 },
    { label: '1y', ms: 365 * 24 * 3600 * 1000 }
];

export const KNOWN_APP_TOPICS = [
    { label: "Waku Default", value: "/waku/2/default-waku/proto" },
    { label: "Toy Chat (Devs)", value: "/toychat/2/huilong/proto" },
    { label: "Status: Profile (Cluster 16)", value: "/status/2/account_profile/proto" },
    { label: "Status: Contacts (Cluster 16)", value: "/status/2/contacts/proto" },
    { label: "Status: Messages (Cluster 16)", value: "/status/2/community_messages/proto" },
    { label: "--- Custom ---", value: "custom" }
];

// Reliable Status.im production fleet nodes (Waku v2)
// Using DNS4 addresses WITHOUT Peer IDs to prevent "Incorrect Length" parsing errors in browser
export const FLEET_PEERS = [
    "/dns4/node-01.ac-cn-hongkong-c.wakuv2.prod.statusim.net/tcp/443/wss",
    "/dns4/node-01.do-ams3.wakuv2.prod.statusim.net/tcp/443/wss",
    "/dns4/node-01.gc-us-central1-a.wakuv2.prod.statusim.net/tcp/443/wss"
];
