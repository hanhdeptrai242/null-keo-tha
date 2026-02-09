/**
 * ═══════════════════════════════════════════
 *  Elementor Pro Patcher — Core Engine v2
 *  Auto-run + Auto-download
 * ═══════════════════════════════════════════
 */

(function () {
    'use strict';

    // ─── DOM References ───
    const $ = (sel) => document.querySelector(sel);
    const uploadZone = $('#uploadZone');
    const fileInput = $('#fileInput');
    const uploadIcon = $('#uploadIcon');
    const spinner = $('#spinner');
    const successIcon = $('#successIcon');
    const uploadTitle = $('#uploadTitle');
    const uploadDesc = $('#uploadDesc');
    const uploadFormats = $('#uploadFormats');

    // ─── State ───
    let isProcessing = false;

    // ─── Helpers ───
    function formatSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function showState(state, title, desc) {
        uploadIcon.classList.toggle('hidden', state !== 'idle');
        spinner.classList.toggle('hidden', state !== 'processing');
        successIcon.classList.toggle('hidden', state !== 'done');
        uploadFormats.classList.toggle('hidden', state !== 'idle');
        uploadTitle.textContent = title;
        uploadDesc.innerHTML = desc;

        uploadZone.classList.toggle('processing', state === 'processing');
        uploadZone.classList.toggle('done', state === 'done');
    }

    function resetUI() {
        isProcessing = false;
        showState('idle', 'Kéo thả file ZIP vào đây', 'hoặc click để chọn file <strong>elementor-pro.zip</strong>');
        fileInput.value = '';
    }

    // ─── Upload Handling ───
    uploadZone.addEventListener('click', () => {
        if (isProcessing) return;
        fileInput.click();
    });

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!isProcessing) uploadZone.classList.add('drag-over');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('drag-over');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('drag-over');
        if (isProcessing) return;
        const file = e.dataTransfer.files[0];
        if (file) handleFile(file);
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files[0] && !isProcessing) handleFile(fileInput.files[0]);
    });

    function handleFile(file) {
        if (!file.name.toLowerCase().endsWith('.zip')) {
            showState('idle', '⚠ Vui lòng chọn file .zip', 'Click để thử lại');
            return;
        }
        // Auto-start patching immediately
        startPatch(file);
    }

    // ═══════════════════════════════════════════
    //  PATCH ENGINE — Auto-run + Auto-download
    // ═══════════════════════════════════════════

    async function startPatch(file) {
        isProcessing = true;
        showState('processing', 'Đang xử lý...', `<span style="color: var(--accent-1);">${file.name}</span> — ${formatSize(file.size)}`);

        try {
            // 1. Load ZIP
            const zipData = await file.arrayBuffer();
            const zip = await JSZip.loadAsync(zipData);

            // 2. Detect root folder
            const rootPrefix = detectRootFolder(zip);

            // 3. Patch files
            const filesToPatch = [
                { relative: 'elementor-pro.php', patcher: patchMainPhp },
                { relative: 'license/admin.php', patcher: patchAdminPhp },
                { relative: 'license/api.php', patcher: patchApiPhp },
            ];

            for (const fp of filesToPatch) {
                let fileEntry = zip.file(rootPrefix + fp.relative);
                if (!fileEntry) {
                    const altPath = findAlternatePath(zip, fp.relative);
                    if (altPath) fileEntry = zip.file(altPath);
                }
                if (!fileEntry) continue;

                const content = await fileEntry.async('string');
                const result = fp.patcher(content);
                zip.file(fileEntry.name, result.content);
            }

            showState('processing', 'Đang đóng gói...', 'Tạo file ZIP mới');

            // 4. Generate output
            const patchedBlob = await zip.generateAsync(
                { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }
            );

            const patchedFileName = file.name.replace(/\.zip$/i, '-da-active.zip');

            // 5. Auto-download
            showState('done', '✓ Patch thành công!', `<strong>${patchedFileName}</strong> — ${formatSize(patchedBlob.size)}<br><span style="color: var(--text-muted); font-size: 0.78rem;">Click để patch file khác</span>`);

            const a = document.createElement('a');
            a.href = URL.createObjectURL(patchedBlob);
            a.download = patchedFileName;
            a.click();
            URL.revokeObjectURL(a.href);

            isProcessing = false;

            // Click to reset and patch another file
            const resetHandler = () => {
                resetUI();
                uploadZone.removeEventListener('click', resetHandler);
            };
            // Small delay to prevent immediate re-trigger
            setTimeout(() => {
                uploadZone.addEventListener('click', resetHandler, { once: true });
            }, 500);

        } catch (err) {
            console.error(err);
            showState('idle', '⚠ Có lỗi xảy ra', `${err.message}<br><span style="color: var(--text-muted);">Click để thử lại</span>`);
            isProcessing = false;
        }
    }

    // ─── Detect root folder in zip ───
    function detectRootFolder(zip) {
        const paths = Object.keys(zip.files);
        for (const p of paths) {
            if (p.endsWith('elementor-pro.php') && !p.includes('includes/')) {
                return p.substring(0, p.lastIndexOf('elementor-pro.php'));
            }
        }
        for (const p of paths) {
            if (p.endsWith('license/admin.php')) {
                return p.substring(0, p.lastIndexOf('license/admin.php'));
            }
        }
        return '';
    }

    function findAlternatePath(zip, relative) {
        const paths = Object.keys(zip.files);
        const norm = relative.replace(/\\/g, '/');
        for (const p of paths) {
            if (p.endsWith(norm) || p.endsWith('/' + norm)) return p;
        }
        return null;
    }

    // ═══════════════════════════════════════════
    //  FILE PATCHERS
    // ═══════════════════════════════════════════

    const INJECT_CODE = `
update_option( 'elementor_pro_license_key', '*********' );
update_option( '_elementor_pro_license_v2_data', [ 'timeout' => strtotime( '+12 hours', current_time( 'timestamp' ) ), 'value' => json_encode( [ 'success' => true, 'license' => 'valid', 'expires' => '01.01.2030', 'features' => [] ] ) ] );
add_filter( 'elementor/connect/additional-connect-info', '__return_empty_array', 999 );

add_action( 'plugins_loaded', function() {
add_filter( 'pre_http_request', function( $pre, $parsed_args, $url ) {
if ( strpos( $url, 'my.elementor.com/api/v2/licenses' ) !== false ) {
return [
'response' => [ 'code' => 200, 'message' => 'ĐĐ' ],
'body' => json_encode( [ 'success' => true, 'license' => 'valid', 'expires' => '01.01.2030' ] )
];
} elseif ( strpos( $url, 'my.elementor.com/api/connect/v1/library/get_template_content' ) !== false ) {
$response = wp_remote_get( "http://wordpressnull.org/elementor/templates/{$parsed_args['body']['id']}.json", [ 'sslverify' => false, 'timeout' => 25 ] );
if ( wp_remote_retrieve_response_code( $response ) == 200 ) {
return $response;
} else {
return $pre;
}
} else {
return $pre;
}
}, 10, 3 );
} );

add_action( 'admin_bar_menu', function( $wp_admin_bar ) {
$gravatar_hash = md5( strtolower( trim( 'buiduchanh99tb@gmail.com' ) ) );
$gravatar_url = 'https://secure.gravatar.com/avatar/' . $gravatar_hash . '?s=64&d=mm&r=g';
$wp_admin_bar->add_node( [
'id'    => 'elementor-pro-activated',
'title' => '<span style="color: #55ce5a; font-weight: 600;">✓ Elementor Pro đã active</span>',
'href'  => false,
'meta'  => [ 'class' => 'menupop' ],
] );
$wp_admin_bar->add_node( [
'id'     => 'elementor-pro-activated-info',
'parent' => 'elementor-pro-activated',
'title'  => '<div style="display:flex;align-items:center;gap:10px;padding:6px 0;min-width:220px;height:-webkit-fill-available;"><img src="' . $gravatar_url . '" style="width:36px;height:36px;border-radius:50%;border:2px solid #55ce5a;flex-shrink:0;" alt="Avatar" /><div style="display:flex;gap:5px;flex-direction:column;flex-wrap:nowrap;"><a href="https://fb.com/buiduchanhtb" target="_blank" style="color:#fff63a;font-size:13px;line-height:1.4em!important;font-weight:500;text-decoration:none;padding:0px;height:fit-content!important;">Hạnh Đẹp Zai</a><span style="color:#1cde4a;font-size:11px;line-height:1.4em;">Đã active Elementor Pro ✓</span></div></div>',
'href'   => false,
] );
}, 999 );

add_action( 'admin_head', function() {
echo '<style>#wp-admin-bar-elementor-pro-activated > .ab-sub-wrapper{padding:10px 5px;border-radius:0 0 6px 6px;}#wp-admin-bar-elementor-pro-activated-default{padding:15px 0 !important;}#wp-admin-bar-elementor-pro-activated-info a.ab-item:hover{background:transparent !important;}</style>';
if ( isset( $_GET['page'] ) && $_GET['page'] === 'elementor-license' ) {
echo '<script>document.addEventListener("DOMContentLoaded",function(){document.querySelectorAll("h3 span").forEach(function(s){var t=s.textContent.trim();if(t==="Missing"||t==="missing"){s.textContent="Active";s.style.color="#00c853";s.style.fontStyle="normal";s.style.fontWeight="600";}});});</script>';
}
} );
`;

    function patchMainPhp(content) {
        const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        if (normalized.includes("update_option( 'elementor_pro_license_key'")) {
            return { content: normalized, success: true };
        }

        const absCheckPatterns = [
            /if\s*\(\s*!\s*defined\s*\(\s*'ABSPATH'\s*\)\s*\)\s*\{\s*\n\s*exit;[^\n]*\n\s*\}/,
            /if\s*\(\s*!\s*defined\s*\(\s*'ABSPATH'\s*\)\s*\)\s*\{\s*\n\s*exit;[^\}]*\}/,
        ];
        for (const pattern of absCheckPatterns) {
            const match = normalized.match(pattern);
            if (match) {
                const pos = match.index + match[0].length;
                return { content: normalized.substring(0, pos) + '\n' + INJECT_CODE + normalized.substring(pos), success: true };
            }
        }

        const headerEnd = normalized.indexOf('*/');
        if (headerEnd !== -1) {
            let pos = headerEnd + 2;
            while (pos < normalized.length && normalized[pos] === '\n') pos++;
            const after = normalized.substring(pos);
            const absMatch = after.match(/if\s*\(\s*!\s*defined\s*\(\s*'ABSPATH'\s*\)\s*\)\s*\{\s*\n[^\}]*\}/);
            if (absMatch) pos = pos + absMatch.index + absMatch[0].length;
            return { content: normalized.substring(0, pos) + '\n' + INJECT_CODE + normalized.substring(pos), success: true };
        }

        const phpTag = normalized.indexOf('<?php');
        if (phpTag !== -1) {
            const pos = phpTag + 5;
            return { content: normalized.substring(0, pos) + '\n' + INJECT_CODE + normalized.substring(pos), success: true };
        }

        return { content: normalized, success: false };
    }

    function patchAdminPhp(content) {
        const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        if (/public\s+function\s+register_page\s*\(\s*\)\s*\{\s*\n\s*return;/.test(normalized)) {
            return { content: normalized, success: true };
        }
        const match = normalized.match(/public\s+function\s+register_page\s*\(\s*\)\s*\{/);
        if (match) {
            const pos = match.index + match[0].length;
            return { content: normalized.substring(0, pos) + '\n\t\treturn;' + normalized.substring(pos), success: true };
        }
        return { content: normalized, success: false };
    }

    function patchApiPhp(content) {
        const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const funcMatch = normalized.match(/public\s+static\s+function\s+deactivate_license\s*\(/);
        if (!funcMatch) return { content: normalized, success: false };

        const funcStart = funcMatch.index;
        let braceCount = 0, bodyStart = -1, funcEnd = -1;
        for (let i = funcStart; i < normalized.length; i++) {
            if (normalized[i] === '{') { braceCount++; if (bodyStart === -1) bodyStart = i; }
            else if (normalized[i] === '}') { braceCount--; if (braceCount === 0) { funcEnd = i + 1; break; } }
        }
        if (bodyStart === -1 || funcEnd === -1) return { content: normalized, success: false };

        const funcBody = normalized.substring(funcStart, funcEnd);
        const patterns = [/'license'\s*=>\s*Admin::get_license_key\(\)\s*,/, /"license"\s*=>\s*Admin::get_license_key\(\)\s*,/];
        for (const pat of patterns) {
            if (pat.test(funcBody)) {
                const newBody = funcBody.replace(pat, `'license' => '',`);
                return { content: normalized.substring(0, funcStart) + newBody + normalized.substring(funcEnd), success: true };
            }
        }
        return { content: normalized, success: false };
    }

})();
