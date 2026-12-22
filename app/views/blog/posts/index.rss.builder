site_url = 'https://benradler.com'

xml.instruct! :xml, version: '1.0'
xml.rss version: '2.0' do
  xml.channel do
    xml.title 'benradler.com'
    xml.description 'A Blog about Technology'
    xml.link "#{site_url}#{blog_posts_path}"

    @posts.each do |post|
      post_url = "#{site_url}#{blog_posts_permalink_path(post)}"

      xml.item do
        xml.title post.title
        xml.description post.body
        xml.pubDate post.created_at.to_fs(:rfc822)
        xml.link post_url
        xml.guid post_url
      end
    end
  end
end
