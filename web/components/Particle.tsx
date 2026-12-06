"use client";

import { ConnectButton, ConnectKitProvider, createConfig, useAccount } from "@particle-network/connectkit";
import { authWalletConnectors } from "@particle-network/connectkit/auth";
import { sepolia } from "@particle-network/connectkit/chains";

/**
 * Sign-in for the business, through Particle Connect.
 *
 * Email or Google, with an embedded wallet on Sepolia - the chain the
 * business's Bloxchain governed Account lives on. Nothing to install and no
 * seed phrase, which is what a marketing team signing in to approve deals needs.
 *
 * Switched on by three keys from the Particle dashboard:
 * NEXT_PUBLIC_PARTICLE_PROJECT_ID, NEXT_PUBLIC_PARTICLE_CLIENT_KEY and
 * NEXT_PUBLIC_PARTICLE_APP_ID. Without them the app runs as before and the
 * sign-in is not shown.
 */

const projectId = process.env.NEXT_PUBLIC_PARTICLE_PROJECT_ID;
const clientKey = process.env.NEXT_PUBLIC_PARTICLE_CLIENT_KEY;
const appId = process.env.NEXT_PUBLIC_PARTICLE_APP_ID;

export const particleEnabled = Boolean(projectId && clientKey && appId);

const config = particleEnabled
  ? createConfig({
      projectId: projectId!,
      clientKey: clientKey!,
      appId: appId!,
      appearance: { mode: "light", language: "en-US" },
      walletConnectors: [authWalletConnectors({ authTypes: ["email", "google"] })],
      chains: [sepolia],
    })
  : null;

export function ParticleProvider({ children }: { children: React.ReactNode }) {
  if (!config) return <>{children}</>;
  return <ConnectKitProvider config={config}>{children}</ConnectKitProvider>;
}

function Inner() {
  const { address, isConnected } = useAccount();
  return (
    <div className="particle">
      <ConnectButton />
      {isConnected && address && (
        <span className="particle__addr mono" title={address}>
          {address.slice(0, 6)}…{address.slice(-4)} · Sepolia
        </span>
      )}
    </div>
  );
}

/** The sign-in button, or nothing when Particle is not configured. */
export function ParticleSignIn() {
  if (!particleEnabled) return null;
  return <Inner />;
}
