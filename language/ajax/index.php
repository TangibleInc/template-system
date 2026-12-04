<?php

use tangible\ajax;

ajax\add_public_action('tangible_template_render', function( $request ) use ($html) {

  $template = $request['template'];
  $hash     = $request['hash'];
  // Verify hash @see /utils/hash.php
  if ( ! $html->verify_data_hash(
    $html->format_signed_data( $template ),
    $hash
  ) ) {
    return ajax\error( [ 'message' => 'Invalid template hash' ] );
  }

  if ( isset( $request['context'] ) && isset( $request['context_hash'] ) ) {

    // variable_types, current_post_id

    $context      = $request['context'];
    $context_hash = $request['context_hash'];

    // Must provide default/empty variable types because JSON en/decode removes them
    $default_variable_types    = $html->get_variable_types_from_template( [] );
    $context['variable_types'] = array_merge(
      $default_variable_types,
      isset( $context['variable_types'] )
        ? $context['variable_types']
        : []
    );

    if ( ! $html->verify_data_hash(
      $html->format_signed_data( $context ),
      $context_hash
    ) ) {
      return ajax\error( [
      'message' => 'Invalid context hash',
      'context' => $context,
      ] );
    }

    if ( isset( $context['variable_types'] ) ) {
      $html->set_variable_types_from_template( $context['variable_types'] );
    }

    if ( ! empty( $context['current_post_id'] ) ) {
      // https://developer.wordpress.org/reference/functions/setup_postdata/
      setup_postdata( $context['current_post_id'] );
    }
  }

  // Allow paginator to set page number
  if ( isset( $request['page'] ) && isset( $template['attributes'] ) ) {
    $template['attributes']['page'] = (int) $request['page'];
  }

  try {
    return $html->render( $template );
  } catch ( \Throwable $th ) {
    return $th->getMessage() . ' in ' . str_replace( ABSPATH, '', $th->getFile() ) . ' on line ' . $th->getLine();
  }
});

ajax\add_public_action('tangible_template_logic_evaluate', function( $request ) use ( $html, $logic ) {

  /**
   * Values should not be rendered as they are not part of the hash
   *
   * @see language/logic/comparison.php
   */
  $html->logic_render_values = false;

  $rule_groups = (array)  ( $request['rule_groups'] ?? [] );
  $hash        = (string) ( $request['hash'] ?? '' );

  // Verify hash @see /utils/hash.php
  if ( ! $html->verify_data_hash(
    $html->format_logic_signed_data( $rule_groups ),
    $hash
  ) ) {
    return ajax\error( [ 'message' => 'Invalid logic hash' ] );
  }

  return $logic->evaluate( $rule_groups );
});
