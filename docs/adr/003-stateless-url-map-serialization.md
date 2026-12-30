# ADR 003: Stateless RLE + Base64URL Map & Seed Sharing

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Users designing custom mazes in the Map Editor need a frictionless way to share both their terrain layout and deterministic SeedRun wave configuration with friends or recruiters. Storing maps in a backend database would introduce hosting costs, cold starts, authentication, and moderation risks—conflicts with the 0 VNĐ static deployment goal.

## Decision

1. Serialize map terrain purely in the URL query string (`?m=<grid>&s=<seed>&a=<algo>`) via `src/game/codec/mapCodec.ts`.
2. Encode the grid with a versioned header `[version=1, width, height]` followed by compact 1-byte **Run-Length Encoding (RLE)** packets: top 3 bits encode tile type (`0..4`), bottom 5 bits encode run length (`1..31`), then Base64URL-encode without padding.
3. Strip runtime `"tower"` tiles back to `"empty"` during serialization so shared links always open as clean playable blueprints.
4. Enforce strict defensive validation on decode (max payload length, supported version, grid bounds `8..32`, exact tile count, exactly 1 Spawn & 1 Goal, and verified Spawn → Goal reachability), gracefully falling back to the default preset with a non-crashing toast on malformed links.

## Consequences

- **Positive:** 100% stateless, 0 VNĐ hosting via static CDN export (`next.config.ts` `output: "export"`), instant 1-click loading, and ~90% smaller URLs compared to raw JSON (typically 60–110 characters for a 240-cell map).
- **Tradeoff:** Map grids are bounded to `32 × 32` max dimensions and 5 base terrain types in codec `v1`; expanding terrain types later requires bumping `CODEC_VERSION` to `2` while retaining a `v1` decoder branch.
