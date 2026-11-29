const express = require('express');
const app = express();
const path = require('path');

app.use(express.json());
const vistaPath = path.join(__dirname, 'public/Vista');
const staticMiddleware = express.static(vistaPath, { index: false });

app.get(['/3dvista', '/3dvista/'], (req, res) => {
    res.sendFile(path.join(vistaPath, 'index.htm'));
});

app.use('/3DVista', staticMiddleware);
app.use(staticMiddleware);

app.get('/', (req, res) => {
    res.redirect('/3DVista');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
