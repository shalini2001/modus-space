import { connection } from "next/server";
import { liveEnabled } from "../server/turn-one";
import RoomForm from "./RoomForm";

export default async function Home() {
  await connection();
  return <RoomForm live={liveEnabled()} />;
}
