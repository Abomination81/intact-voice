import { readFileSync } from 'node:fs';
import { previewSignals } from '../engine/src/signals.ts';

const input = process.argv[2];
const text = input ? readFileSync(input === '-' ? 0 : input, 'utf8')
  : "We're excited to introduce a seamless way to streamline bookings. You can now cancel up to 24 hours before check-in.";
const report = await previewSignals(text);
for (const {start, end, signals} of report.sentences) {
  console.log(text.slice(start, end));
  for (const signal of signals) console.log('  %s  %s', signal.label, signal.match || signal.why);
}
for (const item of report.structure) console.log('  %s', item.label);
