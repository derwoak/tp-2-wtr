# TP 2 - Web Temps Réel

Dépôt Git : https://github.com/derwoak/tp-2-wtr

## Lancement

```bash
docker compose up --build -d
```

- Client participants : http://localhost:3000
- Client animateur : http://localhost:3000/admin.html
- Serveur socket.io : http://localhost:3001

Token animateur de test : `admin-test-token`
(variable d'environnement `ADMIN_TOKEN`, voir `.env.example`)