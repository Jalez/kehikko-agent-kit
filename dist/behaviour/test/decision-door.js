/** Record what the real context hook allowed to leave the shell, including empty requests. */
export function decisionDoor(answer, serve) {
    const bodies = [];
    const replies = [];
    const server = serve({
        hostname: '127.0.0.1', port: 0,
        async fetch(request) {
            const url = new URL(request.url);
            const body = await request.text();
            bodies.push(body);
            const reply = await answer(request.method, url.pathname, url.searchParams, body ? JSON.parse(body) : null, request.headers.get('x-module-ticket'));
            const text = reply?.raw ? String(reply.raw.bytes) : null;
            if (text)
                replies.push(text);
            return new Response(text, { status: reply?.status ?? 404 });
        },
    });
    return { server, bodies, replies };
}
