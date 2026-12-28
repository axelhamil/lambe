export const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1"];

export const LOCAL_HOSTS = LOCAL_HOSTNAMES.map((hostname) => `http://${hostname}/*`);

export const OPTIONAL_HOSTS = ["https://*/*", "http://*/*"];

export const YOUTUBE_MATCHES = ["https://www.youtube.com/*"];

export const YOUTUBE_EMBED_HOSTS = ["https://www.youtube-nocookie.com/*"];

export const YOUTUBE_HOSTS = [...YOUTUBE_MATCHES, ...YOUTUBE_EMBED_HOSTS];

export const YOUTUBE_EMBED_MATCHES = [
  "https://www.youtube.com/embed/*",
  "https://www.youtube-nocookie.com/embed/*",
];
