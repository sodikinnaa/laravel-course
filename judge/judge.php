<?php
/**
 * Laravel Dojo judge.
 *
 * Installs one student's file into a fresh copy of the judge Laravel app, runs the lesson's
 * PHPUnit tests (samples only for "run", samples + hidden for "submit") and writes a JSON
 * verdict in the same shape the Worker and browser use (src/shared.ts: JudgeResult).
 *
 *   php judge/judge.php --lesson=content/lessons/<id> --code=/path/student.php \
 *       --mode=run|submit --out=result.json [--docker]
 *
 * With --docker the tests run inside `php:8.3-cli` with no network, a memory cap and a timeout,
 * so student code can't reach secrets or the internet. Without it they run on this machine
 * (used for local lesson validation).
 *
 * Nothing about the student's code or output is printed to stdout: GitHub Actions logs are public.
 */

declare(strict_types=1);

const TIME_LIMIT = 30;           // seconds for the whole PHPUnit run
const DOCKER_IMAGE = 'php:8.3-cli';
const SIGNATURE_HINT = 'Kode kamu tidak cocok dengan yang diharapkan tes (misalnya nama class, method, '
    . 'parameter atau tipe kembalian berbeda). Bandingkan dengan kode awal dan deskripsi tugas.';

$opts = getopt('', ['lesson:', 'code:', 'mode:', 'out:', 'docker', 'debug']);
define('JUDGE_DEBUG', isset($opts['debug']));
foreach (['lesson', 'code', 'mode', 'out'] as $k) {
    if (!isset($opts[$k])) {
        fwrite(STDERR, "missing --$k\n");
        exit(2);
    }
}
$mode = $opts['mode'] === 'submit' ? 'submit' : 'run';
$started = microtime(true);
$result = judge($opts['lesson'], (string) file_get_contents($opts['code']), $mode, isset($opts['docker']));
$result['mode'] = $mode;
$result['durationMs'] = (int) round((microtime(true) - $started) * 1000);
file_put_contents($opts['out'], json_encode($result, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
exit(0);

// ---------------------------------------------------------------------------------------------

function judge(string $lessonDir, string $code, string $mode, bool $docker): array
{
    $meta = lesson_meta($lessonDir);
    $app = realpath(__DIR__ . '/app');
    $work = sys_get_temp_dir() . '/dojo-' . bin2hex(random_bytes(6));

    // fresh copy of the judge app, sharing vendor/ (read-only for the student in docker)
    copy_dir($app, $work, ['vendor', 'node_modules', 'storage/logs']);
    @mkdir("$work/storage/logs", 0777, true);
    symlink_or_copy("$app/vendor", "$work/vendor", $docker);

    if (is_dir("$lessonDir/support")) {
        copy_dir("$lessonDir/support", $work, []);
    }
    $target = "$work/" . $meta['file'];
    @mkdir(dirname($target), 0777, true);
    file_put_contents($target, $code);

    // Syntax errors: report them up front with the student's line numbers (php -l never runs the code).
    exec('php -l ' . escapeshellarg($target) . ' 2>&1', $lint, $lintExit);
    if ($lintExit !== 0) {
        cleanup($work);
        $msg = trim(preg_replace('/^No syntax errors.*$/m', '', implode("\n", $lint)));
        $msg = str_replace($target, $meta['file'], preg_replace('/^Errors parsing .*$/m', '', $msg));
        return ['verdict' => 'compile_error', 'cases' => [], 'stderr' => truncate(trim($msg))];
    }

    $samples = (string) file_get_contents("$lessonDir/samples.php");
    $hidden = $mode === 'submit' ? (string) file_get_contents("$lessonDir/hidden.php") : '';
    $expected = array_merge(test_names($samples), test_names($hidden));
    @mkdir("$work/tests/Feature", 0777, true); // empty in git, so it may not exist in a checkout
    file_put_contents("$work/tests/Feature/LessonTest.php", test_class($meta, $samples, $hidden));
    @mkdir("$work/.out", 0777, true);

    [$exit, $output, $timedOut] = run_phpunit($work, $docker);
    if (JUDGE_DEBUG) {
        fwrite(STDERR, "--- exit $exit ---\n$output\n--- end ---\n");
    }

    if ($timedOut) {
        cleanup($work);
        return ['verdict' => 'time_limit', 'cases' => [], 'note' => 'Program kamu berjalan terlalu lama. Cek apakah ada loop tanpa akhir.'];
    }

    $junit = "$work/.out/junit.xml";
    $parsed = is_file($junit) ? parse_junit((string) file_get_contents($junit)) : [];
    $clean = clean_output($output, $meta['file']);
    cleanup($work);

    if (!$parsed) {
        // PHPUnit didn't get to run tests: a parse error, a fatal error while loading, ...
        $isStudent = str_contains($clean, $meta['file']);
        return [
            'verdict' => 'compile_error',
            'cases' => [],
            'stderr' => truncate($isStudent ? $clean : SIGNATURE_HINT),
        ];
    }

    $cases = [];
    $hiddenIndex = 0;
    $missing = false;
    foreach ($expected as $name) {
        $isHidden = str_starts_with($name, 'test_hidden_');
        if ($isHidden) {
            $hiddenIndex++;
        }
        $r = $parsed[$name] ?? null;
        if ($r === null) {
            $missing = true;
        }
        $case = [
            'label' => $isHidden ? "Tes tersembunyi $hiddenIndex" : sample_label($name),
            'kind' => $isHidden ? 'hidden' : 'sample',
            'passed' => $r !== null && $r['passed'],
        ];
        if (!$case['passed'] && !$isHidden) {
            $msg = $r === null ? 'Tes ini tidak sempat dijalankan.' : clean_output($r['message'], $meta['file']);
            if ($msg !== '') {
                $case['message'] = truncate($msg, 1500);
            }
        }
        $cases[] = $case;
    }

    // An error inside a hidden test (e.g. calling a method the student didn't define) must not
    // leak the hidden test's code. Sample errors are fine to show.
    $allPassed = !in_array(false, array_column($cases, 'passed'), true);
    $out = ['verdict' => $allPassed ? 'accepted' : ($missing ? 'runtime_error' : 'wrong_answer'), 'cases' => $cases];
    if ($missing) {
        $out['note'] = 'Program berhenti sebelum semua tes selesai.';
    }
    return $out;
}

function lesson_meta(string $dir): array
{
    $md = (string) file_get_contents("$dir/lesson.md");
    if (!preg_match('/^---\n(.*?)\n---/s', $md, $m)) {
        throw new RuntimeException("$dir/lesson.md has no front matter");
    }
    $meta = ['file' => 'app/Solution.php', 'database' => false];
    foreach (explode("\n", $m[1]) as $line) {
        if (preg_match('/^(file|database):\s*(.+)$/', $line, $kv)) {
            $meta[$kv[1]] = $kv[1] === 'database' ? trim($kv[2]) === 'true' : trim($kv[2], " \"'");
        }
    }
    if (!preg_match('#^[A-Za-z0-9_./-]+\.php$#', $meta['file']) || str_contains($meta['file'], '..')) {
        throw new RuntimeException("$dir: invalid file path");
    }
    return $meta;
}

function test_names(string $src): array
{
    preg_match_all('/function\s+(test_(?:sample|hidden)_\w+)\s*\(/', $src, $m);
    return $m[1];
}

function sample_label(string $name): string
{
    $rest = str_replace('_', ' ', substr($name, strlen('test_sample_')));
    return ctype_digit($rest) ? "Tes contoh $rest" : "Contoh: $rest";
}

function test_class(array $meta, string $samples, string $hidden): string
{
    $uses = $meta['database'] ? "    use \\Illuminate\\Foundation\\Testing\\RefreshDatabase;\n" : '';
    // Files outside app/ (plain functions) are not autoloaded: load them for every test.
    $require = str_starts_with($meta['file'], 'app/') ? '' :
        "    protected function setUp(): void\n    {\n        parent::setUp();\n        require_once base_path('{$meta['file']}');\n    }\n";
    return "<?php\n\nnamespace Tests\\Feature;\n\nuse Tests\\TestCase;\n\nclass LessonTest extends TestCase\n{\n"
        . $uses . $require . "\n" . indent($samples) . "\n" . indent($hidden) . "}\n";
}

function indent(string $s): string
{
    $s = preg_replace('/^<\?php\s*/', '', trim($s));
    return $s === '' ? '' : preg_replace('/^(?=.)/m', '    ', $s) . "\n";
}

function run_phpunit(string $work, bool $docker): array
{
    $phpunit = ['php', '-d', 'memory_limit=256M', 'vendor/bin/phpunit', '--no-progress', '--colors=never',
        '--log-junit', '.out/junit.xml', 'tests/Feature/LessonTest.php'];
    if ($docker) {
        $cmd = array_merge(['docker', 'run', '--rm', '--network', 'none', '--memory', '512m', '--cpus', '1',
            '--pids-limit', '128', '-v', "$work:/app", '-w', '/app', DOCKER_IMAGE, 'timeout', (string) TIME_LIMIT], $phpunit);
    } else {
        $cmd = array_merge(['timeout', (string) TIME_LIMIT], $phpunit);
    }
    $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes, $work);
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $exit = proc_close($proc);
    return [$exit, (string) $output, $exit === 124];
}

/** @return array<string, array{passed: bool, message: string}> */
function parse_junit(string $xml): array
{
    $doc = @simplexml_load_string($xml);
    if ($doc === false) {
        return [];
    }
    $out = [];
    foreach ($doc->xpath('//testcase') ?: [] as $tc) {
        $name = (string) $tc['name'];
        $fail = $tc->failure ?? $tc->error ?? null;
        $out[$name] = ['passed' => $fail === null && !isset($tc->skipped), 'message' => $fail === null ? '' : (string) $fail];
    }
    return $out;
}

function clean_output(string $text, string $studentFile): string
{
    $text = str_replace(["\r\n", "\r"], "\n", $text);
    // container / temp paths -> project-relative paths
    $text = preg_replace('#(/app/|/tmp/dojo-[0-9a-f]+/)#', '', $text);
    $lines = array_filter(explode("\n", $text), static function (string $l): bool {
        // stack frames into the framework or the judge's test file are noise
        return !preg_match('#^(vendor/|tests/Feature/LessonTest\.php:\d+$|PHPUnit |Runtime:|Configuration:|Time:|There (was|were) \d)#', ltrim($l));
    });
    return trim(preg_replace("/\n{3,}/", "\n\n", implode("\n", $lines)));
}

function truncate(string $s, int $max = 6000): string
{
    return strlen($s) > $max ? substr($s, 0, $max) . "\n… (dipotong)" : $s;
}

function copy_dir(string $from, string $to, array $skip): void
{
    @mkdir($to, 0777, true);
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($from, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST);
    foreach ($it as $item) {
        $rel = substr($item->getPathname(), strlen($from) + 1);
        foreach ($skip as $s) {
            if ($rel === $s || str_starts_with($rel, "$s/")) {
                continue 2;
            }
        }
        $dest = "$to/$rel";
        $item->isDir() ? @mkdir($dest, 0777, true) : copy($item->getPathname(), $dest);
    }
}

function symlink_or_copy(string $vendor, string $dest, bool $docker): void
{
    // Docker only sees the mounted work dir, so a symlink to the host vendor would dangle there.
    if ($docker) {
        exec('cp -r ' . escapeshellarg($vendor) . ' ' . escapeshellarg($dest));
    } else {
        // Symlink each package, but copy autoload.php, composer/ and bin/: PHP resolves __DIR__ through
        // symlinks, so a symlinked autoloader would map App\ to the original app/, not this copy.
        @mkdir($dest, 0777, true);
        foreach (scandir($vendor) as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            if (in_array($entry, ['autoload.php', 'composer', 'bin'], true)) {
                exec('cp -r ' . escapeshellarg("$vendor/$entry") . ' ' . escapeshellarg("$dest/$entry"));
            } else {
                symlink("$vendor/$entry", "$dest/$entry");
            }
        }
    }
}

function cleanup(string $dir): void
{
    exec('rm -rf ' . escapeshellarg($dir));
}
