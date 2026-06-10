const { chromium } = require('playwright');
const http = require('http');
const net = require('net');
const { Client } = require('ssh2');

async function startRemoteServer() {
    try {
        const HTTP_PORT = 8080;
        const WS_PORT = 9222; 
        const sshConfig = {
            host: process.env.PW_DEVSERVER_SSH_HOST,
            port: Number(process.env.PW_DEVSERVER_SSH_PORT || 22),
            username: process.env.PW_DEVSERVER_SSH_USER,
            password: process.env.PW_DEVSERVER_SSH_PASSWORD
        };

        if (!sshConfig.host || !sshConfig.username || !sshConfig.password) {
            throw new Error('Missing SSH config. Set PW_DEVSERVER_SSH_HOST, PW_DEVSERVER_SSH_USER, and PW_DEVSERVER_SSH_PASSWORD.');
        }

        // 1. Start Playwright on port 8081
        console.log('Launching Playwright browser server...');
        const browserServer = await chromium.launchServer({ 
            headless: false,
            port: WS_PORT,
            args: [
              '--window-size=1920,1080',
              '--force-device-scale-factor=1'
            ] 
        });
        
        const internalWsEndpoint = browserServer.wsEndpoint();
        console.log(`[Playwright] Internal WS Endpoint: ${internalWsEndpoint}`);

        // 2. Create the Local HTTP Server on port 8080
        const localServer = http.createServer((req, res) => {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            
            if (req.url === '/endpoint' && req.method === 'GET') {
                res.writeHead(200);
                // Rewrites URL so the remote client connects directly back to remote's port 8081
                const remoteWsEndpoint = internalWsEndpoint.replace(`:${WS_PORT}`, `:${WS_PORT}`);
                res.end(JSON.stringify({ wsEndpoint: remoteWsEndpoint }));
            } else {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Not Found' }));
            }
        });

        localServer.listen(HTTP_PORT, () => {
            console.log(`[Webserver] Listening on http://localhost:${HTTP_PORT}`);
            
            // 3. Initialize the SSH Connection
            console.log('[SSH] Connecting to remote machine...');
            const conn = new Client();
            
            conn.on('error', (err) => console.error('❌ [SSH Error]:', err.message));
            conn.on('close', () => console.log('[SSH] Connection closed.'));

            conn.on('ready', () => {
                console.log('[SSH] Authenticated! Mapping matching ports...');
                
                // Forward Port 1: HTTP Traffic (Remote 8080 -> Local 8080)
                conn.forwardIn('0.0.0.0', HTTP_PORT, (err) => {
                    if (err) return console.error(`❌ [Forward Error ${HTTP_PORT}]:`, err.message);
                    console.log(`✅ [SSH] Forward Active: Remote port ${HTTP_PORT} -> Local HTTP port ${HTTP_PORT}`);
                });

                // Forward Port 2: WebSocket Traffic (Remote 8081 -> Local 8081)
                conn.forwardIn('0.0.0.0', WS_PORT, (err) => {
                    if (err) return console.error(`❌ [Forward Error ${WS_PORT}]:`, err.message);
                    console.log(`✅ [SSH] Forward Active: Remote port ${WS_PORT} -> Local Playwright port ${WS_PORT}`);
                });
            });

            // 4. Router for Incoming Traffic
            conn.on('tcp connection', (info, accept, reject) => {
                const remoteChannel = accept();
                let localTargetPort;

                // Match the remote destination port to our local listening port
                if (info.destPort === HTTP_PORT) {
                    localTargetPort = HTTP_PORT;
                } else if (info.destPort === WS_PORT) {
                    localTargetPort = WS_PORT;
                } else {
                    remoteChannel.end();
                    return;
                }

                const localSocket = net.connect(localTargetPort, 'localhost'); 
                
                remoteChannel.pipe(localSocket);
                localSocket.pipe(remoteChannel);
                
                localSocket.on('error', () => remoteChannel.end());
                remoteChannel.on('error', () => localSocket.end());
            });

            conn.connect(sshConfig);
        });

    } catch (error) {
        console.error('Fatal initialization error:', error);
    }
}

startRemoteServer();
