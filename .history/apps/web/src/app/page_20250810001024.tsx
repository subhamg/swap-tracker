"use client";
import { useEffect, useMemo, useState } from "react";
import { Badge, Card, Group, Table, Text, Title } from "@mantine/core";

type Swap = {
  id: string;
  slot: string;
  timestamp: string;
  userAddress: string;
  fromToken: string;
  toToken: string;
  fromAmount: string;
  toAmount: string;
  fromAmountUi?: string;
  toAmountUi?: string;
  txHash: string;
};

export default function Home() {
  const [swaps, setSwaps] = useState<Swap[]>([]);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    fetch(`${apiBase}/swaps/latest`)
      .then((r) => r.json())
      .then((data) => setSwaps(data));
  
    let cleanup = () => {};
    (async () => {
      const { io } = await import("socket.io-client"); // named import also ok
      const socket = io(apiBase, { transports: ["websocket"] });
      socket.on("swap", (payload: Swap) => {
        setSwaps((prev) => [payload, ...prev].slice(0, 10));
      });
      cleanup = () => socket.close();
    })();
  
    return () => cleanup();
  }, []);
  

  const rows = useMemo(() => swaps.map((s) => (
    <Table.Tr key={s.id}>
      <Table.Td>
        <Text size="xs" c="dimmed">{new Date(s.timestamp).toLocaleString()}</Text>
        <Text size="xs" c="dimmed">Slot #{s.slot}</Text>
      </Table.Td>
      <Table.Td>
        <Badge variant="light">{s.fromToken}</Badge>
        <Text fw={600} style={{ fontFamily: "monospace" }}>{s.fromAmountUi ?? s.fromAmount}</Text>
      </Table.Td>
      <Table.Td>
        <Badge variant="light" color="teal">{s.toToken}</Badge>
        <Text fw={600} style={{ fontFamily: "monospace" }}>{s.toAmountUi ?? s.toAmount}</Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm" style={{ fontFamily: "monospace" }}>{s.userAddress.slice(0, 6)}…</Text>
        <Text size="xs" c="dimmed">Tx {s.txHash.slice(0, 8)}…</Text>
      </Table.Td>
    </Table.Tr>
  )), [swaps]);

  return (
    <div style={{ maxWidth: 1100, margin: "32px auto", padding: 16 }}>
      <Group justify="space-between" mb="md">
        <Title order={2}>Solana Swap Tracker</Title>
        <Badge variant="outline">Last {swaps.length} swaps</Badge>
      </Group>
      <Card withBorder shadow="sm" radius="md">
        <Table stickyHeader horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Time / Slot</Table.Th>
              <Table.Th>From</Table.Th>
              <Table.Th>To</Table.Th>
              <Table.Th>User / Tx</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows}
          </Table.Tbody>
        </Table>
      </Card>
    </div>
  );
}
