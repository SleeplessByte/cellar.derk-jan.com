import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";

/** Undo the "quoted-printable" encoding, which cuts long lines such as a link. */
const decode = (mail: string) =>
  mail
    .replaceAll("=\r\n", "")
    .replace(/=([0-9A-F]{2})/g, (_, code: string) =>
      String.fromCharCode(parseInt(code, 16)),
    );

/**
 * Receive mail on a free port, instead of sending it.
 *
 * It only knows what nodemailer says to it.
 *
 * @returns the received mails, the address and a function to stop
 */
export async function startMailbox() {
  const mails: string[] = [];

  function receive(socket: Socket) {
    let input = "";
    let isInMail = false;
    socket.write("220 localhost\r\n");
    socket.on("data", (data) => {
      input += data.toString();
      if (isInMail) {
        const end = input.indexOf("\r\n.\r\n");
        if (end >= 0) {
          mails.push(decode(input.slice(0, end)));
          input = "";
          isInMail = false;
          socket.write("250 OK\r\n");
        }
        return;
      }
      for (const command of input.split("\r\n").slice(0, -1)) {
        if (command === "DATA") {
          isInMail = true;
          socket.write("354 Go on\r\n");
        } else if (command === "QUIT") {
          socket.end("221 Bye\r\n");
        } else {
          socket.write("250 OK\r\n");
        }
      }
      input = "";
    });
    socket.on("error", () => socket.destroy());
  }

  const server = createServer(receive);
  await new Promise<void>((resolve) => {
    server.listen(0, "localhost", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    mails,
    url: `smtp://localhost:${port}`,
    stop: () => server.close(),
  };
}
