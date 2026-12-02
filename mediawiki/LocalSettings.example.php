<?php
// Add these lines to the target Wiki's existing LocalSettings.php.
// Replace only the example hostname; the release builder fills the exact asset path.
wfLoadExtension( 'ChunkbaseNH' );
$wgChunkbaseNHEmbedUrl = 'https://maps.example.org/__EMBED_PATH__';
