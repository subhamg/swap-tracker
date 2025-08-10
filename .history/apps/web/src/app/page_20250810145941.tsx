"use client";

import { useEffect, useMemo, useState } from "react";
import { Anchor, Badge, Card, CopyButton, Group, Table, Text, Title, Tooltip, ActionIcon, Flex, NumberInput } from "@mantine/core";
import { IconCopy, IconCheck } from "@tabler/icons-react";
import { useSwaps } from "@/lib/useSwaps";

const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 });

const formatAmt = (raw?: string, ui?: string) => ui ?? (raw ? nf.format(Number(raw)) : "");

const EXPLORER = process.env.NEXT_PUBLIC_SOL_EXPLORER_BASE ?? "https://solscan.io";

export default function Home() {
  const { swaps, loading } = useSwaps(10);
  const [status, setStatus] = useState<{ latestSlot: number; queueSize: number; processing: number } | null>(null);
  const [minUsd, setMinUsd] = useState<number | ''>('');

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    const id = setInterval(async () => {
      try {
        const r = await fetch(`${apiBase}/swaps/status`, { cache: "no-store" });
        const s = await r.json();
        setStatus(s);
      } catch {}
    }, 5000);
    return () => clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    const m = typeof minUsd === 'number' && minUsd > 0 ? minUsd : 0;
    if (!m) return swaps;
    const toNum = (raw?: string, ui?: string) => {
      const v = ui ?? raw;
      return v ? Number(v) : 0;
    };
    return swaps.filter((s) => {
      if (s.toToken === 'USDC') return toNum(s.toAmount, s.toAmountUi) >= m;
      if (s.fromToken === 'USDC') return toNum(s.fromAmount, s.fromAmountUi) >= m;
      return false;
    });
  }, [swaps, minUsd]);

  const rows = useMemo(
    () =>
      filtered.map((s) => (
        <Table.Tr key={s.id}>
          <Table.Td>
            <Text size="xs">{new Date(s.timestamp).toLocaleString()}</Text>
            <Text size="xs" c="dimmed">Slot #{s.slot}</Text>
          </Table.Td>

          <Table.Td style={{ textAlign: "right" }}>
            <Flex gap="xs"  direction="column" align="flex-end">
              <Badge variant="light">{s.fromToken}</Badge>
              <Text fw={600} ff="monospace">{formatAmt(s.fromAmount, s.fromAmountUi)}</Text>
            </Flex>
          </Table.Td>

          <Table.Td style={{ textAlign: "right" }}>
            <Flex gap="xs" direction="column" align="flex-end">
              <Badge variant="light" color="teal">{s.toToken}</Badge>
              <Text fw={600} ff="monospace">{formatAmt(s.toAmount, s.toAmountUi)}</Text>
            </Flex>
          </Table.Td>

          <Table.Td>
            <Group gap="xs" wrap="nowrap">
              <Tooltip label={s.userAddress}>
                <Text size="sm" ff="monospace" truncate w={160} aria-label={`User ${s.userAddress}`}>
                  {s.userAddress}
                </Text>
              </Tooltip>
              <CopyButton value={s.userAddress} timeout={1500}>
                {({ copied, copy }) => (
                  <ActionIcon variant="subtle" onClick={copy} aria-label="Copy user address">
                    {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  </ActionIcon>
                )}
              </CopyButton>
            </Group>

            <Group gap="xs" wrap="nowrap">
              <Tooltip label={s.txHash}>
                <Anchor
                  size="xs"
                  c="dimmed"
                  href={`${EXPLORER}/tx/${s.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  truncate
                  w={160}
                  aria-label={`Open tx ${s.txHash} on explorer`}
                >
                  {s.txHash}
                </Anchor>
              </Tooltip>
              <CopyButton value={s.txHash} timeout={1500}>
                {({ copied, copy }) => (
                  <ActionIcon variant="subtle" onClick={copy} aria-label="Copy tx hash">
                    {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                  </ActionIcon>
                )}
              </CopyButton>
            </Group>
          </Table.Td>
        </Table.Tr>
      )),
    [filtered]
  );

  if (loading) return <div className="p-6">Loading…</div>;

  return (
    <div style={{ maxWidth: "100vw", margin: "32px auto", padding: 16 }}>
      <Group justify="space-between" mb="md">
        <Title order={2}>Solana Swap Tracker</Title>
        <Group gap="xs">
          <NumberInput
            placeholder="Min USD"
            value={minUsd}
            onChange={(v) => setMinUsd(typeof v === 'number' ? v : '')}
            step={50}
            min={0}
            maw={120}
          />
          <Badge variant="outline">Showing {filtered.length} / {swaps.length}</Badge>
          {status && <Badge color="blue" variant="light">Slot {status.latestSlot}</Badge>}
        </Group>
      </Group>
      <Card withBorder shadow="sm" radius="md">
        <Table stickyHeader highlightOnHover horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Time / Slot</Table.Th>
              <Table.Th style={{ textAlign: "right" }}>From</Table.Th>
              <Table.Th style={{ textAlign: "right" }}>To</Table.Th>
              <Table.Th>User / Tx</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>{rows}</Table.Tbody>
        </Table>
      </Card>
    </div>
  );
}
