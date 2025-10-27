// project/server/routes/milp.js
//
// This router provides endpoints for running the MILP algorithm implemented in
// `algorithm/milp.py` and for retrieving the results it generates. The Python
// script is executed using Node's child_process API. Output files (images and
// CSVs) are stored in the `algorithm/results` directory. The router exposes
// routes to list the available result files and to serve individual files
// directly to the client.

import express from 'express';
import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';

const router = express.Router();

// All MILP endpoints require the authenticated admin user (solarev@gmail.com).
router.use(requireAuth, requireAdmin);

// Resolve paths to the algorithm script and results directory. We derive
// the absolute location of the `algorithm` folder relative to this file. The
// algorithm folder lives at the project root (e.g. `<repo>/project/algorithm`),
// which is two directories up from this routes file. Using explicit
// resolution avoids ambiguity when the server is executed from different
// working directories.
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// __dirname => /.../project/server/routes, so stepping up twice yields /.../project
const ALGO_DIR = path.resolve(__dirname, '..', '..', 'algorithm');
const RESULTS_DIR = path.join(ALGO_DIR, 'results');
const SCRIPT_PATH = path.join(ALGO_DIR, 'milp.py');


/**
 * POST /api/milp/run
 * Execute the Python MILP script. On success this will overwrite any
 * existing files in the results directory with new output. The client
 * can call the /results endpoint afterwards to retrieve the updated list
 * of files.
 */
router.post('/run', async (req, res) => {
  // Construct the command to run the script. Use python3 if available
  const cmd = `python "${SCRIPT_PATH}"`;
  exec(cmd, { cwd: ALGO_DIR }, (error, stdout, stderr) => {
    if (error) {
      console.error('MILP execution error:', error);
      return res.status(500).json({ error: error.message, stderr });
    }
    // Return stdout to the caller for debugging purposes
    return res.json({ ok: true, stdout, stderr });
  });
});

/**
 * GET /api/milp/results
 * List all image and CSV files currently present in the results directory. The
 * client can use these names to fetch individual files via the /results/:file
 * route. Images are filtered by extension (png, jpg, jpeg, gif) and CSVs by
 * the .csv extension.
 */
router.get('/results', async (req, res) => {
  fs.readdir(RESULTS_DIR, (err, files) => {
    if (err) {
      console.error('Unable to read results directory', err);
      return res.status(500).json({ error: 'Failed to read results directory' });
    }
    const images = files.filter(f => /\.(png|jpg|jpeg|gif)$/i.test(f));
    const csvs = files.filter(f => /\.csv$/i.test(f));
    return res.json({ images, csvs });
  });
});

/**
 * GET /api/milp/results/:file
 * Serve a single result file. If the requested file does not exist a 404 is
 * returned. Files are served using `res.sendFile` which will set the
 * appropriate headers based on the file type.
 */
router.get('/results/:file', async (req, res) => {
  const requested = req.params.file;
  // Prevent directory traversal attacks by normalising the requested path
  const safeName = path.basename(requested);
  const filePath = path.join(RESULTS_DIR, safeName);
  fs.access(filePath, fs.constants.R_OK, (err) => {
    if (err) {
      return res.status(404).send('File not found');
    }
    return res.sendFile(filePath);
  });
});

export default router;
