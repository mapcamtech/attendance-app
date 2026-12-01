import { app } from './app.js';
import { config } from './config.js';

app.listen(config.port, () => {
  console.log(`Attendance API listening on port ${config.port}`);
});
