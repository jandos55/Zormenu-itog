<?php
declare(strict_types=1);

namespace App\Services;

use App\Support\Settings;
use Psr\Http\Message\UploadedFileInterface;

final class UploadService
{
    public function saveFromPsr7(UploadedFileInterface $file): string
    {
        if ($file->getError() !== UPLOAD_ERR_OK) {
            throw new \InvalidArgumentException('Сурет жүктелмеді');
        }

        $maxBytes  = (int) Settings::get('upload.max_bytes', 524288);
        $uploadDir = (string) Settings::get('paths.upload_dir');
        $urlPrefix = (string) Settings::get('upload.url_prefix', '/uploads/images');

        $size = $file->getSize() ?? 0;
        if ($size > $maxBytes) {
            throw new \InvalidArgumentException(
                'Файл тым үлкен (макс ' . ($maxBytes / 1024) . ' KB)'
            );
        }

        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $tmp = $uploadDir . '/tmp_' . bin2hex(random_bytes(8));
        $file->moveTo($tmp);

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime  = $finfo->file($tmp);
        $extByMime = [
            'image/jpeg'  => 'jpg',
            'image/jpg'   => 'jpg',
            'image/pjpeg' => 'jpg',
            'image/png'   => 'png',
        ];
        if (!isset($extByMime[$mime])) {
            @unlink($tmp);
            throw new \InvalidArgumentException('Тек JPEG немесе PNG форматы қабылданады');
        }

        $name = bin2hex(random_bytes(16)) . '.' . $extByMime[$mime];
        $dest = $uploadDir . '/' . $name;

        if (!rename($tmp, $dest)) {
            @unlink($tmp);
            throw new \RuntimeException('Файл сақталмады');
        }

        return $urlPrefix . '/' . $name;
    }
}
