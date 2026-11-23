# Agent Note: an inline mail image resolves and pins the address it fetches

Status: implemented

English | [中文](2026-11-23-mail-image-egress-guard.zh.md)

## Problem

`emailImage` handed a sender-supplied image address to `fetch` with `redirect: 'follow'`. The only check was `isPrivateImageHost`, which inspected the hostname string: it caught `127.0.0.1`, `localhost`, and the usual private literals, but a public name that resolves to `127.0.0.1` passed, and a redirect was inspected only after `fetch` had already followed it and connected. The mail-link download had already solved this with a resolved, checked, pinned request, so the product carried two different answers to the same question.

## Decision

### One module owns the address table and the pinned request

`packages/faberloom/connections/src/egress-address.ts` holds the single table of loopback, private, link-local, carrier-grade NAT, multicast, reserved, and unspecified ranges, plus `isBlockedAddress`, `publicAddress`, `pinnedRequest`, and `readLimited`. `dsh-tool-faberloom`'s `download.ts` imports it and re-exports the former helpers, so its consumers and tests keep one import path, and the image fetch uses the same code instead of a second copy of the list.

### Every answer is checked, and a literal without resolving

`publicAddress` resolves the host once and refuses when any answer is blocked, not only the first, so a mixed answer set cannot hide a private entry. A literal is checked directly; a WHATWG URL keeps the brackets of an IPv6 literal, so the brackets are stripped before `isIP`. An IPv4-mapped IPv6 literal takes the verdict of the embedded address.

### The socket goes to the checked address

`pinnedRequest` opens the request with a `lookup` that returns the checked address while the URL keeps the original `Host` and TLS server name. That closes the rebinding window between check and connect. Node's happy-eyeballs resolver asks for every address at once, so the lookup answers the `all` form with a one-entry list as well as the single-address form.

### Each redirect repeats the work, under one deadline

`fetchEmailImage` follows at most five redirects itself. Every hop is parsed again as an absolute `http` or `https` URL, resolved again, checked again, and sent to its own checked address. The 8-second budget is one deadline for the whole chain, and each hop's abort signal is the remaining time. A declared `content-length` over 4 MB is refused before reading, the stream is cut at the first chunk that passes the cap, the type must be `image/*`, and an empty body is refused.

## Alternatives considered

**Keep the hostname check and add a DNS lookup.** Rejected: a lookup that is not pinned leaves the rebinding window open, which is the case the download tool already closed.

**Pin through an undici dispatcher for global `fetch`.** Rejected: it adds a dependency and a second HTTP stack for one call, while the Node request API already supports the pinned `lookup`.

**Keep two range tables, one per consumer.** Rejected: the two checks had already drifted (one resolved, one did not), and a new range would have to be added twice.

**An allow-list of image hosts.** Rejected: mail points at arbitrary customer and carrier domains, and the list would rot.

## Consequences

A public host that publishes any private answer is refused, which is the conservative direction. `emailImage` no longer uses global `fetch`, so a test that mocked `fetch` had to move to the resolver and sender seams; a local server proves the pin by naming a host that does not resolve. The download tool keeps its messages and caps. A redirect to `file:` or to a private address stops the chain. The image budget and the download budget stay separate, because a mail image and a saved file have different acceptable sizes.

## Testing

`corepack pnpm run typecheck` passes for both compiler faces. `vitest run packages/faberloom/view/tests/email-image.spec.ts packages/faberloom/tool-faberloom/tests/mail-download.spec.ts` passes 25 tests in 2 files, 8 of them in `email-image.spec.ts`: a public host returns its bytes and the request goes to the checked address; a public host resolving to loopback is refused before connecting; a private literal is refused without resolving; a redirect to a private address is refused; a public redirect is followed; an endless redirect chain is refused at the sixth hop; a missing destination, a non-image, an empty body, a declared oversize, and an error status are refused; and a pinned request reaches a local server whose hostname does not resolve. `vitest run packages/faberloom/connections` passes 57 tests. `oxlint` reports no findings on the touched files.
